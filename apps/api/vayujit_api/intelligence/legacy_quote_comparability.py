"""Read-only integrity projection; legacy quotes have no authoritative normalized price basis.

No payload key is promoted into a tier, unit, FX or delivery authority here. Canonical
SupplierProduct/commercial terms and economic snapshots remain their own authorities.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from collections.abc import Mapping, Sequence
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

VERSION = "legacy-quote-integrity-v1"


def _json(value: object) -> Any:
    if isinstance(value, (Decimal, uuid.UUID)):
        return str(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, Mapping):
        return {str(k): _json(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json(v) for v in value]
    return value


def _number(value: object) -> Decimal | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None
    return number if number.is_finite() else None


def _date(value: object) -> datetime | None:
    try:
        result = value if isinstance(value, datetime) else datetime.fromisoformat(str(value))
    except (ValueError, TypeError):
        return None
    # Unknown historical timezone must not be silently treated as UTC.
    return result if result.tzinfo is not None and result.utcoffset() is not None else None


def _dimension(key: str, label: str, state: str, reason: str) -> dict[str, str]:
    return {"key": key, "label": label, "state": state, "reason": reason}


def project_legacy_quotes(
    *,
    rfq_id: str,
    requirement_version: int,
    requirement_payload: Mapping[str, object] | None,
    quotes: Sequence[Mapping[str, object]],
    evaluated_at: datetime,
) -> dict[str, Any]:
    """Preserve originals and explain why direct price ranking is not established.

    This is intentionally not a substitute for canonical normalization. Even apparently
    matching legacy quotes stay ineligible until their tier/unit/delivery basis is linked.
    """
    if evaluated_at.tzinfo is None or evaluated_at.utcoffset() is None:
        raise ValueError("An explicit timezone-aware evaluation time is required.")
    raw_quantity = requirement_payload.get("target_quantity") if requirement_payload else None
    quantity = _number(raw_quantity)
    quantity_valid = quantity is not None and quantity > 0
    original_quotes = [_json(dict(q)) for q in quotes]
    latest: dict[str, int] = {}
    for q in quotes:
        supplier, version = str(q.get("supplier_id") or ""), q.get("version")
        if supplier and isinstance(version, int) and not isinstance(version, bool) and version > 0:
            latest[supplier] = max(latest.get(supplier, 0), version)
    current = [
        q
        for q in quotes
        if str(q.get("supplier_id") or "") in latest
        and q.get("version") == latest[str(q.get("supplier_id") or "")]
        and not isinstance(q.get("version"), bool)
    ]
    currencies = {
        str(q["currency"]).upper()
        for q in current
        if isinstance(q.get("currency"), str)
        and len(str(q["currency"])) == 3
        and str(q["currency"]).isascii()
        and str(q["currency"]).isalpha()
    }
    rows = []
    for q, source_record in zip(quotes, original_quotes, strict=True):
        original = dict(source_record)
        supplier = str(q.get("supplier_id") or "")
        version = q.get("version")
        valid_version = (
            bool(supplier)
            and isinstance(version, int)
            and not isinstance(version, bool)
            and version > 0
        )
        is_latest = valid_version and latest.get(supplier) == version
        superseded = (
            isinstance(version, int) and valid_version and version < latest.get(supplier, 0)
        )
        duplicates = is_latest and (
            sum(
                1
                for item in current
                if item.get("supplier_id") == q.get("supplier_id")
                and item.get("version") == version
            )
            > 1
        )
        quoted, expiry = _date(q.get("quote_date")), _date(q.get("valid_until"))
        expired = expiry is not None and expiry < evaluated_at  # Existing sourcing quote rule.
        if expired:
            validity_state, validity_reason = (
                "EXPIRED",
                "Recorded expiry is before the evaluation time.",
            )
        elif quoted is None or expiry is None:
            validity_state, validity_reason = (
                "UNKNOWN",
                "Quote date/expiry or timezone is unknown; validity is unconfirmed.",
            )
        elif expiry < quoted or quoted > evaluated_at:
            validity_state, validity_reason = (
                "INVALID",
                "Quote dates conflict or the quote date is in the future.",
            )
        else:
            validity_state, validity_reason = (
                "CURRENT",
                "Within the recorded expiry; this does not verify supplier terms or a price basis.",
            )
        currency = q.get("currency")
        valid_currency = (
            isinstance(currency, str)
            and len(currency) == 3
            and currency.isascii()
            and currency.isalpha()
        )
        currency_conflict = valid_currency and len(currencies) > 1
        moq, price = _number(q.get("moq")), _number(q.get("unit_price"))
        dimensions = [
            _dimension(
                "requested_quantity",
                "Requested quantity",
                "RECORDED" if quantity_valid else "UNKNOWN",
                (
                    "Exact RFQ-pinned quantity; the quote's quantity unit is unconfirmed."
                    if quantity_valid
                    else "Pinned target_quantity is missing/invalid; no current/MOQ fallback."
                ),
            ),
            _dimension(
                "price_tier",
                "Applicable price tier",
                "UNKNOWN",
                "No authoritative tier linkage. Arbitrary payload tiers cannot select a price.",
            ),
            _dimension(
                "unit_pack",
                "Unit / pack / conversion",
                "UNKNOWN",
                "Unit/pack basis is not linked. No conversion or normalized price was assumed.",
            ),
            _dimension(
                "currency_fx",
                "Currency / FX",
                ("CONFLICT" if currency_conflict else "RECORDED" if valid_currency else "UNKNOWN"),
                (
                    "Currencies differ; no linked canonical FX source/date or conversion exists."
                    if currency_conflict
                    else (
                        "Same currency is not full comparability; no FX conversion was performed."
                        if valid_currency
                        else "Currency is missing/invalid; no conversion or default was used."
                    )
                ),
            ),
            _dimension(
                "moq",
                "MOQ",
                "UNKNOWN" if moq is not None and moq > 0 else "INVALID",
                (
                    "MOQ has no unit/pack basis; requested-quantity eligibility is unconfirmed."
                    if moq is not None and moq > 0
                    else "Positive MOQ is missing or invalid; no zero was assumed."
                ),
            ),
            _dimension(
                "freight_delivery",
                "Freight / delivery basis",
                "UNKNOWN",
                "Freight/delivery basis is not linked; requested RFQ terms or generic lines "
                "do not prove accepted terms. No free freight was assumed.",
            ),
            _dimension(
                "lead_time",
                "Lead time",
                "UNKNOWN",
                "No lead-time linkage. Quote age and validity are not lead time.",
            ),
            _dimension("validity", "Quote validity", validity_state, validity_reason),
            _dimension(
                "version",
                "Quote version",
                (
                    "SUPERSEDED"
                    if superseded
                    else ("CONFLICT" if duplicates else "CURRENT" if is_latest else "UNKNOWN")
                ),
                (
                    "A newer supplier quote version exists; no older-price fallback is permitted."
                    if superseded
                    else (
                        "Conflicting latest supplier versions; do not silently select one."
                        if duplicates
                        else (
                            "Latest recorded version; its commercial basis is not verified."
                            if is_latest
                            else "Supplier/version identity is missing or invalid."
                        )
                    )
                ),
            ),
        ]
        eligibility = (
            "SUPERSEDED"
            if superseded
            else (
                "EXPIRED"
                if expired
                else (
                    "INCOMPATIBLE"
                    if currency_conflict or duplicates or validity_state == "INVALID"
                    else "INCOMPLETE"
                )
            )
        )
        if price is None or price < 0:
            dimensions[1]["reason"] += " Original unit price is also missing or invalid."
        rows.append(
            {
                "quote_id": str(q.get("id") or ""),
                "quote_reference": str(q.get("quote_reference") or "Unreferenced quote"),
                "supplier_id": supplier,
                "version": version,
                "eligibility": eligibility,
                "ranking_eligible": False,
                "dimensions": dimensions,
                "original": original,
                "source_record": source_record,
                "normalized": {
                    "unit_price": None,
                    "currency": None,
                    "quantity_unit": None,
                    "status": "NOT_PERFORMED",
                    "calculation_version": None,
                    "reason": "No linked legacy tier/unit/pack/freight/FX basis. "
                    "Use canonical Economics inputs and calculations.",
                    "source_quote_id": str(q.get("id") or ""),
                    "source_quote_version": version,
                },
            }
        )
        # Explicit null/string preserves precision independently of the old JSON float encoder.
        original["unit_price"] = str(q["unit_price"]) if q.get("unit_price") is not None else None
        original["currency"] = currency if isinstance(currency, str) else None
    reasons = [
        "Incomplete legacy bases: no price ranking, cheapest/best designation "
        "or automatic Economics import is established."
    ]
    if not quantity_valid:
        reasons.append("Requested quantity is unknown in the pinned requirement snapshot.")
    if len(currencies) > 1:
        reasons.append("Current currencies differ; no canonical FX conversion was supplied.")
    if any(r["eligibility"] in {"EXPIRED", "SUPERSEDED"} for r in rows):
        reasons.append(
            "Expired/superseded terms remain visible as history, not eligible current offers."
        )
    status = (
        "NO_QUOTES"
        if not rows
        else (
            "INSUFFICIENT_QUOTES"
            if len(latest) < 2
            else "NOT_DIRECTLY_COMPARABLE" if len(currencies) > 1 else "NEEDS_EVIDENCE"
        )
    )
    if len(latest) < 2:
        reasons.append(
            "Two distinct suppliers are needed; versions of one supplier are not separate offers."
        )
    lineage = {
        "rfq_id": rfq_id,
        "requirement_version": requirement_version,
        "requirement_payload": _json(requirement_payload),
        "quotes": original_quotes,
    }
    return {
        "comparison_version": VERSION,
        "rfq_id": rfq_id,
        "status": status,
        "comparable": False,
        "ranking_eligible": False,
        "ranking": [],
        "best_quote_id": None,
        "reasons": reasons,
        "evaluated_at": evaluated_at.isoformat(),
        "read_semantics": "REQUEST_PROJECTION_NOT_PERSISTED_COMPARISON",
        "requested_quantity": {
            "original": _json(raw_quantity),
            "value": str(quantity) if quantity_valid else None,
            "requirement_version": requirement_version,
            "source": "SourcingRequirementVersion.payload.target_quantity",
        },
        "input_fingerprint": hashlib.sha256(
            json.dumps(lineage, sort_keys=True, separators=(",", ":")).encode()
        ).hexdigest(),
        "rows": rows,
        "human_selection_limit": "A HUMAN choice does not establish equivalent terms, "
        "normalize costs, verify a supplier or authorize execution.",
    }
