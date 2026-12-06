"""Exact recorded RFQ terms into the existing canonical economic input authority."""

from __future__ import annotations

import copy
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from vayujit_api.intelligence.economic_models import EconomicContext, EconomicQuoteInput
from vayujit_api.intelligence.economic_schemas import EconomicQuoteInputCreate
from vayujit_api.intelligence.sourcing_comparison_service import (
    _capture,
    saved_comparison,
)

KEY = "recorded_quote_link_v1"


def active_inputs(rows: list[EconomicQuoteInput]) -> list[EconomicQuoteInput]:
    replaced = {
        str(link.get("supersedes_input_id"))
        for row in rows
        if isinstance(link := (row.metadata_json or {}).get(KEY), dict)
        and link.get("schema") == KEY
        and link.get("supersedes_input_id")
    }
    return [row for row in rows if str(row.id) not in replaced]


def _scope(
    db: Session,
    owner: Any,
    context: EconomicContext,
    saved: dict[str, Any],
    quote: dict[str, Any],
    normalized: dict[str, Any],
) -> None:
    if not context.product_id or str(context.product_id) != saved["product_id"]:
        raise HTTPException(
            409,
            "Select the exact linked Product in this economic context; no "
            "replacement is permitted.",
        )
    if context.canonical_supplier_id:
        from vayujit_api.intelligence.cross_marketplace_models import (
            CrossMarketplaceSupplierLink,
        )

        sources = set(
            str(sid)
            for sid in db.scalars(
                select(CrossMarketplaceSupplierLink.supplier_id).where(
                    CrossMarketplaceSupplierLink.owner_id == owner.id,
                    CrossMarketplaceSupplierLink.canonical_supplier_id
                    == context.canonical_supplier_id,
                )
            )
        )
    else:
        sources = {str(context.supplier_id)} if context.supplier_id else set()
    if quote["supplier_id"] not in sources:
        raise HTTPException(
            409,
            "Choose this quote's exact supplier context first; identities are not interchangeable.",
        )
    result = saved["payload"]["projection"]["recorded_price_comparison"]
    if (
        context.target_quantity is None
        or Decimal(str(context.target_quantity)) != Decimal(result["requested_quantity"])
        or context.quantity_unit != normalized["quantity_unit"]
        or context.base_currency != normalized["currency"]
    ):
        raise HTTPException(
            409,
            "Context quantity/unit/currency differs from the reviewed tier basis. "
            "Update the context and recompute; no FX or unit conversion is "
            "assumed.",
        )


def prepare_linked_input(
    db: Session, owner: Any, context: EconomicContext, data: EconomicQuoteInputCreate
) -> dict[str, Any]:
    from vayujit_api.intelligence.economic_models import EconomicCostComponent
    from vayujit_api.intelligence.economic_service import fingerprint

    source = data.recorded_source
    assert source is not None
    if context.version != source.expected_context_version:
        raise HTTPException(
            409,
            "Economic context/input selection changed. Reload before explicitly importing terms.",
        )
    saved = saved_comparison(db, owner, source.comparison_id)
    current = _capture(db, owner, uuid.UUID(saved["rfq_id"]), lock=True)
    if (
        saved["freshness"]["status"] != "CURRENT"
        or current["dependency_fingerprint"] != saved["payload"]["dependency_fingerprint"]
    ):
        raise HTTPException(
            409,
            "The comparison is stale. Recompute and review a new saved comparison "
            "before importing.",
        )
    payload = saved["payload"]
    result = payload["projection"].get("recorded_price_comparison") or {}
    quote = next(
        (
            r
            for r in result.get("rows", [])
            if r["quote_id"] == str(data.supplier_quote_id) and r["version"] == source.quote_version
        ),
        None,
    )
    if not quote or not quote["eligible"] or not quote.get("normalized"):
        raise HTTPException(
            409,
            "Exact quote/version has incomplete or incompatible terms. Review its "
            "recorded evidence; no older quote is substituted.",
        )
    normalized = quote["normalized"]
    _scope(db, owner, context, saved, quote, normalized)
    rows = list(
        db.scalars(
            select(EconomicQuoteInput).where(
                EconomicQuoteInput.owner_id == owner.id,
                EconomicQuoteInput.context_id == context.id,
            )
        )
    )
    active = [r for r in active_inputs(rows) if r.unit_price is not None]
    if (
        len(active) > 1
        or (active and str(source.supersedes_input_id) != str(active[0].id))
        or (not active and source.supersedes_input_id)
    ):
        raise HTTPException(
            409,
            "Explicitly select the one existing price input to replace, or use a "
            "separate unambiguous context. No first/latest input is silently "
            "selected.",
        )
    if db.scalar(
        select(EconomicCostComponent.id).where(
            EconomicCostComponent.owner_id == owner.id,
            EconomicCostComponent.context_id == context.id,
            EconomicCostComponent.category == "PRODUCT_COST",
        )
    ):
        raise HTTPException(
            409,
            "An explicit PRODUCT_COST component takes precedence here. Review it "
            "or use a separate context; importing a quote must not hide that cost "
            "basis.",
        )
    original = next(r for r in payload["projection"]["rows"] if r["quote_id"] == quote["quote_id"])[
        "original"
    ]
    version = next(
        r
        for r in payload["quote_version_snapshots"]
        if r["quote_id"] == quote["quote_id"] and r["version"] == source.quote_version
    )
    link = {
        "schema": KEY,
        "request_fingerprint": fingerprint(data.model_dump()),
        "comparison_id": saved["id"],
        "comparison_integrity": payload["snapshot_integrity"],
        "rfq_id": saved["rfq_id"],
        "quote_id": quote["quote_id"],
        "quote_version": source.quote_version,
        "quote_version_snapshot_id": version["snapshot_id"],
        "product_id": saved["product_id"],
        "supplier_id": quote["supplier_id"],
        "original": copy.deepcopy(original),
        "normalized": copy.deepcopy(normalized),
        "source_version": copy.deepcopy(version),
        "context_version_at_import": context.version,
        "supersedes_input_id": (
            str(source.supersedes_input_id) if source.supersedes_input_id else None
        ),
        "selection": "EXPLICIT_HUMAN_INPUT_CHOICE_NOT_SUPPLIER_OR_PROCUREMENT_APPROVAL",
        "override": (
            {
                "value": str(source.unit_price_override),
                "reason": (source.override_reason or "").strip(),
                "provenance": "ASSUMED_SELLER_OVERRIDE",
            }
            if source.unit_price_override is not None
            else None
        ),
    }
    return {
        "context_id": context.id,
        "idempotency_key": data.idempotency_key,
        "product_id": context.product_id,
        "supplier_id": uuid.UUID(quote["supplier_id"]),
        "supplier_quote_id": data.supplier_quote_id,
        "quote_reference": original.get("quote_reference"),
        "unit_price": (
            source.unit_price_override
            if source.unit_price_override is not None
            else Decimal(normalized["unit_price"])
        ),
        "currency": normalized["currency"],
        "unit_basis": "PER_UNIT",
        "moq": Decimal(str(original["moq"])),
        "moq_unit": normalized["quantity_unit"],
        "quoted_lead_time_days": normalized["lead_time_days"],
        "incoterm": normalized["incoterm"],
        "quote_date": datetime.fromisoformat(original["quote_date"]),
        "valid_until": datetime.fromisoformat(original["valid_until"]),
        "provenance": "ASSUMED" if source.unit_price_override is not None else "QUOTED",
        "freshness": "CURRENT",
        "assumption_reason": (
            source.override_reason if source.unit_price_override is not None else None
        ),
        "notes": data.notes,
        "metadata_json": {KEY: link},
    }


def quote_view(
    db: Session, owner: Any, context: EconomicContext, row: EconomicQuoteInput
) -> dict[str, Any]:
    view = {k: copy.deepcopy(v) for k, v in vars(row).items() if not k.startswith("_")}
    link = (row.metadata_json or {}).get(KEY)
    state, reason = (
        "UNLINKED",
        "Manually recorded input: inspect its evidence, or import an exact "
        "saved comparison/quote version. No automatic refresh is claimed.",
    )
    if isinstance(link, dict):
        try:
            saved = saved_comparison(db, owner, uuid.UUID(str(link["comparison_id"])))
            quote = next(
                r
                for r in saved["payload"]["projection"]["recorded_price_comparison"]["rows"]
                if r["quote_id"] == link["quote_id"] and r["version"] == link["quote_version"]
            )
            _scope(db, owner, context, saved, quote, link["normalized"])
            expected_price = (link.get("override") or {}).get(
                "value", link["normalized"]["unit_price"]
            )
            consistent = (
                link.get("schema") == KEY
                and quote["normalized"] == link["normalized"]
                and saved["payload"]["snapshot_integrity"] == link["comparison_integrity"]
                and str(row.supplier_quote_id) == link["quote_id"]
                and str(row.product_id) == link["product_id"]
                and str(row.supplier_id) == link["supplier_id"]
                and Decimal(str(row.unit_price)) == Decimal(str(expected_price))
                and row.currency == link["normalized"]["currency"]
                and row.unit_basis == "PER_UNIT"
            )
            state = (
                "CURRENT" if consistent and saved["freshness"]["status"] == "CURRENT" else "STALE"
            )
            reason = (
                "Recorded source is current; claims remain unverified and no "
                "commercial approval is implied."
                if state == "CURRENT"
                else (
                    "Source changed: recompute/review a new comparison and explicitly "
                    "replace this input. History and overrides remain frozen."
                )
            )
        except (HTTPException, KeyError, ValueError, StopIteration, TypeError):
            state, reason = (
                "STALE",
                "Source or context is missing/inaccessible/incompatible. Review the "
                "exact scope and record a new explicit linked input; no alternative "
                "was substituted.",
            )
    elif row.supplier_quote_id:
        state, reason = (
            "UNKNOWN",
            "Legacy quote reference has no pinned comparison/version. Review and "
            "explicitly replace it using an exact saved comparison.",
        )
    if state in {"STALE", "UNKNOWN"}:
        view["freshness"] = "STALE"  # A review-required price must not silently support COMPLETE.
    view["recorded_link_status"] = {"status": state, "reason": reason}
    return view


def selected_views(
    db: Session, owner: Any, context: EconomicContext, rows: list[EconomicQuoteInput]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    history = [quote_view(db, owner, context, row) for row in rows]
    active_ids = {r.id for r in active_inputs(rows)}
    selected = [r for r in history if r["id"] in active_ids]
    if (
        any(KEY in (row.metadata_json or {}) for row in rows)
        and len([r for r in selected if r["unit_price"] is not None]) != 1
    ):
        for row in selected:
            row["freshness"] = "STALE"
            row["recorded_link_status"] = {
                "status": "UNKNOWN",
                "reason": "Multiple or missing active price inputs: explicitly review "
                "an unambiguous cost basis. No latest/cheapest choice was made.",
            }
    return selected, history
