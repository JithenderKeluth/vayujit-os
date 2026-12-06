"""Durable snapshots of the existing recorded-price projection; no approval effects."""

from __future__ import annotations

import copy
import hashlib
import json
import uuid
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any, cast

from fastapi import HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from vayujit_api.audit.service import record_event
from vayujit_api.intelligence.legacy_quote_comparability import _date
from vayujit_api.intelligence.quote_commercial_terms import TERMS_KEY
from vayujit_api.intelligence.sourcing_comparison_models import SourcingQuoteComparisonSnapshot
from vayujit_api.intelligence.sourcing_models import (
    RequestForQuote,
    RFQSupplier,
    SourcingRequirement,
    SourcingRequirementVersion,
    SupplierQuote,
    SupplierQuoteVersion,
)
from vayujit_api.intelligence.sourcing_schemas import QuoteComparisonSave
from vayujit_api.intelligence.sourcing_service import compare_quotes, get_owned, now
from vayujit_api.intelligence.supplier_models import Supplier
from vayujit_api.products.models import Product


def _json(value: Any) -> Any:
    return json.loads(json.dumps(value, default=str))


def _fingerprint(value: Any) -> str:
    return hashlib.sha256(
        json.dumps(value, default=str, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def _capture(db: Session, owner: Any, rfq_id: uuid.UUID, *, lock: bool = False) -> dict[str, Any]:
    rfq = get_owned(db, RequestForQuote, owner.id, rfq_id, lock=lock)
    requirement = get_owned(db, SourcingRequirement, owner.id, rfq.requirement_id, lock=lock)
    if requirement.product_id is None:
        raise HTTPException(
            409, "An exact owned Product is required; no product fallback is permitted."
        )
    product = get_owned(db, Product, owner.id, requirement.product_id, lock=lock)
    query = select(SourcingRequirementVersion).where(
        SourcingRequirementVersion.owner_id == owner.id,
        SourcingRequirementVersion.requirement_id == requirement.id,
        SourcingRequirementVersion.version == rfq.requirement_version,
    )
    pinned = db.scalar(query.with_for_update() if lock else query)
    links = list(
        db.scalars(
            select(RFQSupplier)
            .where(RFQSupplier.owner_id == owner.id, RFQSupplier.rfq_id == rfq_id)
            .order_by(RFQSupplier.supplier_id)
        )
    )
    selected = {str(link.supplier_id) for link in links}
    for link in links:
        get_owned(db, Supplier, owner.id, link.supplier_id, lock=lock)
    quotes = select(SupplierQuote).where(
        SupplierQuote.owner_id == owner.id, SupplierQuote.rfq_id == rfq_id
    )
    current_rows = list(db.scalars(quotes.with_for_update() if lock else quotes))
    if any(str(quote.supplier_id) not in selected for quote in current_rows):
        raise HTTPException(
            409, "Quote supplier membership differs from this RFQ; review its exact scope."
        )
    projection = compare_quotes(db, owner, rfq_id)
    version_query = (
        select(SupplierQuoteVersion)
        .where(
            SupplierQuoteVersion.owner_id == owner.id,
            SupplierQuoteVersion.quote_id.in_([q.id for q in current_rows]),
        )
        .order_by(SupplierQuoteVersion.quote_id, SupplierQuoteVersion.version)
    )
    versions = list(db.scalars(version_query.with_for_update() if lock else version_query))
    by_version = {(str(v.quote_id), v.version): v for v in versions}
    version_refs = []
    eligible_ids = {
        r["quote_id"] for r in projection["recorded_price_comparison"]["rows"] if r["eligible"]
    }
    for quote in sorted(current_rows, key=lambda q: (str(q.id), q.version)):
        source = by_version.get((str(quote.id), quote.version))
        if str(quote.id) in eligible_ids:
            original = source.snapshot if source is not None else {}
            recorded_terms = quote.payload.get(TERMS_KEY)
            try:
                consistent = (
                    str(original.get("rfq_id")) == str(quote.rfq_id)
                    and str(original.get("supplier_id")) == str(quote.supplier_id)
                    and Decimal(str(original.get("unit_price"))) == Decimal(str(quote.unit_price))
                    and original.get("currency") == quote.currency
                    and original.get("moq") == quote.moq
                    and original.get("quote_reference") == quote.quote_reference
                    and _date(original.get("valid_until")) == _date(quote.valid_until)
                    and (
                        original.get("quote_date") is None
                        or _date(original.get("quote_date")) == _date(quote.quote_date)
                    )
                    and original.get("evidence_refs") == quote.evidence_refs
                    and isinstance(recorded_terms, dict)
                    and original.get("commercial_terms") == recorded_terms.get("terms")
                    and not original.get("lines")
                )
            except (InvalidOperation, TypeError, ValueError, AttributeError):
                consistent = False
            if not consistent:
                raise HTTPException(
                    409,
                    {
                        "code": "QUOTE_VERSION_EVIDENCE_UNAVAILABLE",
                        "message": "An original quote version is missing or inconsistent. "
                        "Record/review a new explicit quote version; "
                        "retrying the same preview cannot repair history.",
                    },
                )
        version_refs.append(
            {
                "quote_id": str(quote.id),
                "version": quote.version,
                "state": "RECORDED" if source is not None else "MISSING_LEGACY_VERSION",
                "snapshot_id": str(source.id) if source is not None else None,
                "snapshot": _json(source.snapshot) if source is not None else None,
            }
        )
    product_identity = {
        key: getattr(product, key, None)
        for key in (
            "id",
            "name",
            "sku",
            "category",
            "product_type",
            "status",
            "short_description",
            "description",
            "weight_value",
            "weight_unit",
        )
    }
    context = {
        "owner_id": str(owner.id),
        "product_id": str(product.id),
        "product": _json(product_identity),
        "rfq": {
            "id": str(rfq.id),
            "version": rfq.version,
            "requirement_id": str(requirement.id),
            "requirement_version": rfq.requirement_version,
            "payload": _json(rfq.payload),
            "status": rfq.status,
            "dispatch_status": rfq.dispatch_status,
        },
        "requirement": {
            "id": str(requirement.id),
            "version": rfq.requirement_version,
            "payload": _json(pinned.payload) if pinned is not None else None,
        },
        "selected_supplier_ids": sorted(selected),
        "quote_version_snapshots": version_refs,
    }
    dependency_fingerprint = _fingerprint(
        {"context": context, "evaluation_fingerprint": projection["evaluation_fingerprint"]}
    )
    return {
        "schema_version": "saved-recorded-comparison-v1",
        **context,
        "projection": _json(projection),
        "dependency_fingerprint": dependency_fingerprint,
    }


def _owned_snapshot(
    db: Session, owner: Any, comparison_id: uuid.UUID
) -> SourcingQuoteComparisonSnapshot:
    return cast(
        SourcingQuoteComparisonSnapshot,
        get_owned(db, SourcingQuoteComparisonSnapshot, owner.id, comparison_id),
    )


def _same_request(
    row: SourcingQuoteComparisonSnapshot, rfq_id: uuid.UUID, data: QuoteComparisonSave
) -> bool:
    return (
        row.rfq_id == rfq_id
        and row.product_id == data.product_id
        and row.evaluation_fingerprint == data.expected_evaluation_fingerprint
        and row.payload["rfq"]["version"] == data.expected_rfq_version
        and row.recompute_of == data.recompute_of
    )


def saved_comparison(db: Session, owner: Any, comparison_id: uuid.UUID) -> dict[str, Any]:
    row = _owned_snapshot(db, owner, comparison_id)
    payload = copy.deepcopy(row.payload)
    unsigned = {k: v for k, v in payload.items() if k != "snapshot_integrity"}
    if (
        _fingerprint(unsigned) != payload.get("snapshot_integrity")
        or payload.get("owner_id") != str(row.owner_id)
        or payload.get("product_id") != str(row.product_id)
        or payload.get("dependency_fingerprint") != row.dependency_fingerprint
        or payload.get("rfq", {}).get("id") != str(row.rfq_id)
    ):
        raise HTTPException(409, "Saved comparison integrity could not be established.")
    try:
        current = _capture(db, owner, row.rfq_id)
        stale = current["dependency_fingerprint"] != row.dependency_fingerprint
        freshness = {
            "status": "STALE" if stale else "CURRENT",
            "reasons": (
                [
                    "Dependencies, validity or calculation changed. "
                    "Review and explicitly recompute a new snapshot."
                ]
                if stale
                else []
            ),
        }
    except HTTPException as exc:
        if exc.status_code not in {404, 409}:
            raise
        freshness = {
            "status": "STALE",
            "reasons": [
                "A dependency is missing, inaccessible or no longer in the saved scope. "
                "History is retained; no alternative was substituted."
            ],
        }
    return {
        "id": str(row.id),
        "owner_id": str(row.owner_id),
        "product_id": str(row.product_id),
        "rfq_id": str(row.rfq_id),
        "version": row.version,
        "recompute_of": str(row.recompute_of) if row.recompute_of else None,
        "evaluated_at": row.evaluated_at.isoformat(),
        "created_at": row.created_at.isoformat(),
        "payload": payload,
        "freshness": freshness,
        "authority": "IMMUTABLE_ADVISORY_HISTORY_NOT_HUMAN_SELECTION_OR_AUTHORIZATION",
    }


def list_saved_comparisons(db: Session, owner: Any, rfq_id: uuid.UUID) -> list[dict[str, Any]]:
    # Scope by retained reference/owner, not an existing RFQ: history survives deletion.
    rows = list(
        db.scalars(
            select(SourcingQuoteComparisonSnapshot)
            .where(
                SourcingQuoteComparisonSnapshot.owner_id == owner.id,
                SourcingQuoteComparisonSnapshot.rfq_id == rfq_id,
            )
            .order_by(
                SourcingQuoteComparisonSnapshot.version.desc(), SourcingQuoteComparisonSnapshot.id
            )
        )
    )
    return [
        {
            "id": str(r.id),
            "product_id": str(r.product_id),
            "rfq_id": str(r.rfq_id),
            "version": r.version,
            "evaluated_at": r.evaluated_at.isoformat(),
        }
        for r in rows
    ]


def save_comparison(
    db: Session, owner: Any, rfq_id: uuid.UUID, data: QuoteComparisonSave
) -> dict[str, Any]:
    if db.get_bind().dialect.name == "postgresql":
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:key))"),
            {"key": f"sourcing-comparison:{owner.id}:{data.idempotency_key}"},
        )
    get_owned(db, RequestForQuote, owner.id, rfq_id, lock=True)
    existing = db.scalar(
        select(SourcingQuoteComparisonSnapshot).where(
            SourcingQuoteComparisonSnapshot.owner_id == owner.id,
            SourcingQuoteComparisonSnapshot.idempotency_key == data.idempotency_key,
        )
    )
    if existing is not None:
        if not _same_request(existing, rfq_id, data):
            raise HTTPException(
                409, "Comparison replay changed; review and prepare a new explicit save."
            )
        return saved_comparison(db, owner, existing.id)
    if data.recompute_of is not None:
        parent = _owned_snapshot(db, owner, data.recompute_of)
        if parent.rfq_id != rfq_id or parent.product_id != data.product_id:
            raise HTTPException(409, "Recompute must retain the exact saved Product and RFQ.")
    payload = _capture(db, owner, rfq_id, lock=True)
    if (
        payload["product_id"] != str(data.product_id)
        or payload["rfq"]["version"] != data.expected_rfq_version
        or payload["projection"]["evaluation_fingerprint"] != data.expected_evaluation_fingerprint
    ):
        raise HTTPException(
            409,
            "Comparison dependencies changed after review. "
            "Recompute the exact scope before saving.",
        )
    version = (
        int(
            db.scalar(
                select(func.max(SourcingQuoteComparisonSnapshot.version)).where(
                    SourcingQuoteComparisonSnapshot.owner_id == owner.id,
                    SourcingQuoteComparisonSnapshot.rfq_id == rfq_id,
                )
            )
            or 0
        )
        + 1
    )
    payload["snapshot_integrity"] = _fingerprint(payload)
    row = SourcingQuoteComparisonSnapshot(
        owner_id=owner.id,
        product_id=data.product_id,
        rfq_id=rfq_id,
        version=version,
        idempotency_key=data.idempotency_key,
        evaluation_fingerprint=data.expected_evaluation_fingerprint,
        dependency_fingerprint=payload["dependency_fingerprint"],
        recompute_of=data.recompute_of,
        payload=payload,
        evaluated_at=datetime.fromisoformat(payload["projection"]["evaluated_at"]),
        created_at=now(),
    )
    try:
        with db.begin_nested():
            db.add(row)
            db.flush()
    except IntegrityError:
        # Only the exact owner/key/request may be replayed after a uniqueness race.
        replay = db.scalar(
            select(SourcingQuoteComparisonSnapshot).where(
                SourcingQuoteComparisonSnapshot.owner_id == owner.id,
                SourcingQuoteComparisonSnapshot.idempotency_key == data.idempotency_key,
            )
        )
        if replay is not None and _same_request(replay, rfq_id, data):
            return saved_comparison(db, owner, replay.id)
        raise HTTPException(
            409, "Concurrent comparison save changed the scope; refresh before retrying."
        ) from None
    record_event(
        db,
        actor_id=owner.id,
        action="intelligence.sourcing_comparison_created",
        entity_type="sourcing_quote_comparison",
        entity_id=row.id,
        metadata={
            "version": version,
            "rfq_id": str(rfq_id),
            "recompute_of": str(data.recompute_of) if data.recompute_of else None,
        },
        idempotency_key=f"sourcing-comparison:{row.id}",
    )
    db.commit()
    return saved_comparison(db, owner, row.id)
