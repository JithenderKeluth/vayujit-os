"""Bounded identity-unit, same-currency recorded merchandise-price comparison."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping
from contextlib import suppress
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation, localcontext
from typing import Any

from pydantic import ValidationError

from vayujit_api.intelligence.quote_commercial_terms import (
    CALCULATION_VERSION,
    TERMS_KEY,
    RecordedCommercialTerms,
)


def comparison_evaluation_fingerprint(projection: Mapping[str, Any]) -> str:
    stable = {
        k: v for k, v in projection.items() if k not in {"evaluated_at", "evaluation_fingerprint"}
    }
    return hashlib.sha256(
        json.dumps(stable, default=str, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def normalize_recorded_quotes(
    legacy: Mapping[str, Any], requirement: Mapping[str, object] | None
) -> dict[str, Any]:
    """Layer over A, never reinterpret its old UNKNOWN records or create approvals.

    The only conversion is an explicitly declared identical unit/pack-size-one basis.
    Freight exclusions are scope, not an assumed zero. No FX or landed cost is computed.
    """
    quantity_text = legacy["requested_quantity"]["value"]
    quantity = Decimal(quantity_text) if quantity_text is not None else None
    raw_unit = requirement.get("target_unit") if requirement else None
    unit = raw_unit if isinstance(raw_unit, str) else None
    supported_units = {"PIECE", "KG", "LITRE", "METRE"}
    rows: list[dict[str, Any]] = []
    for row in legacy["rows"]:
        original = row["original"]
        dimensions = {d["key"]: d["state"] for d in row["dimensions"]}
        reasons: list[str] = []
        payload = original.get("payload") or {}
        saved = payload.get(TERMS_KEY) if isinstance(payload, dict) else None
        terms = None
        try:
            if saved is not None:
                terms = RecordedCommercialTerms.model_validate(saved["terms"])
                if saved.get("provenance") != "SELLER_ENTERED_UNVERIFIED":
                    reasons.append("Unrecognized commercial-term provenance.")
                declared_price = Decimal(str(saved.get("original_unit_price")))
                stored_price = Decimal(str(original.get("unit_price")))
                if not declared_price.is_finite() or declared_price != stored_price:
                    reasons.append(
                        "Original recorded scalar price differs from stored price; "
                        "investigate precision or stale terms."
                    )
        except (ValidationError, InvalidOperation, ValueError, KeyError, TypeError, AttributeError):
            reasons.append("Recorded commercial terms are malformed; record a new quote version.")
        if terms is None:
            reasons.append(
                "Legacy quote has no valid explicit commercial terms; nothing was inferred."
            )
        if quantity is None or quantity <= 0 or quantity > Decimal("1000000000"):
            reasons.append("RFQ-pinned requested quantity is missing or invalid.")
        if unit not in supported_units:
            reasons.append(
                "RFQ-pinned target unit is unknown or unsupported; create an explicit requirement."
            )
        if dimensions["version"] != "CURRENT":
            reasons.append(
                "Quote version is superseded, conflicting or unknown; no old-price fallback."
            )
        if dimensions["validity"] != "CURRENT":
            reasons.append("Quote is expired or validity/timezone is unknown or conflicting.")
        if original.get("status") not in {"received", "accepted"}:
            reasons.append("Quote is not in a current received/accepted state.")
        if original.get("recorded_lines"):
            reasons.append(
                "Additional quoted line charges are not normalized here; "
                "review canonical Economics before price ordering."
            )
        price: Decimal | None = None
        tier: dict[str, object] | None = None
        if terms is not None:
            if terms.unit != unit or terms.unit not in supported_units or terms.pack_size != 1:
                reasons.append(
                    "Unit/pack mismatch or missing explicit conversion: "
                    "only identical units with pack size 1 are supported."
                )
            try:
                moq = Decimal(str(original.get("moq")))
                if not moq.is_finite() or moq <= 0 or quantity is None or quantity < moq:
                    reasons.append(
                        "Requested quantity does not meet the recorded MOQ or MOQ is invalid."
                    )
            except (InvalidOperation, ValueError, TypeError):
                reasons.append("Recorded MOQ is invalid.")
            if terms.pricing == "FLAT":
                with suppress(InvalidOperation, ValueError, TypeError):
                    price = Decimal(str(original.get("unit_price")))
            elif terms.pricing == "TIERS":
                applicable = [
                    t for t in terms.price_tiers if quantity is not None and quantity >= t.quantity
                ]
                if applicable:
                    selected = applicable[-1]
                    price = selected.amount
                    tier = selected.model_dump(mode="json")
                else:
                    reasons.append("Requested quantity is below the first explicit tier threshold.")
            else:
                reasons.append("Explicit FLAT or TIERS pricing is missing.")
            if price is None or not price.is_finite() or price < 0:
                reasons.append("Applicable price is missing or invalid.")
                price = None
            if terms.freight == "UNKNOWN" or not terms.incoterm or not terms.delivery_basis:
                reasons.append("Freight inclusion, incoterm or delivery basis is unknown.")
            if terms.lead_time_days is None:
                reasons.append("Lead time is unknown; quote validity is not lead time.")
        currency = original.get("currency")
        if (
            not isinstance(currency, str)
            or len(currency) != 3
            or not currency.isascii()
            or not currency.isalpha()
        ):
            reasons.append("Original quote currency is invalid.")
        normalized = None
        if not reasons and price is not None and quantity is not None and terms is not None:
            with localcontext() as ctx:
                ctx.prec = 50
                total = (price * quantity).quantize(Decimal("0.00000001"), rounding=ROUND_HALF_UP)
            normalized = {
                "unit_price": format(price, "f"),
                "requested_quantity_total": format(total, "f"),
                "currency": currency,
                "quantity_unit": unit,
                "pack_size": 1,
                "conversion_factor": "1",
                "conversion_basis": "EXPLICIT_IDENTICAL_UNIT_PACK_ONE",
                "fx": "NOT_APPLIED_SAME_CURRENCY_REQUIRED",
                "selected_tier": tier,
                "freight": terms.freight,
                "incoterm": terms.incoterm,
                "delivery_basis": terms.delivery_basis,
                "lead_time_days": terms.lead_time_days,
                "calculation_version": CALCULATION_VERSION,
                "rounding": "Decimal; total 8 decimal places ROUND_HALF_UP; unit price unrounded",
                "source_quote_id": row["quote_id"],
                "source_quote_version": row["version"],
                "input_fingerprint": legacy["input_fingerprint"],
                "provenance": "DERIVED_FROM_SELLER_ENTERED_UNVERIFIED_TERMS",
            }
        rows.append(
            {
                "quote_id": row["quote_id"],
                "supplier_id": row["supplier_id"],
                "version": row["version"],
                "eligible": not reasons,
                "reasons": reasons,
                "normalized": normalized,
                "current": dimensions["version"] != "SUPERSEDED",
            }
        )
    current = [r for r in rows if r["current"]]
    eligible = [r for r in current if r["eligible"]]
    reasons = []
    if len({r["supplier_id"] for r in eligible}) < 2:
        reasons.append("Two eligible distinct suppliers are required for price ordering.")
    if len(current) != len(eligible):
        reasons.append(
            "One or more current quotes have missing/incompatible terms; "
            "no complete-set price ordering."
        )
    currencies = {r["normalized"]["currency"] for r in eligible}
    delivery = {
        (r["normalized"]["freight"], r["normalized"]["incoterm"], r["normalized"]["delivery_basis"])
        for r in eligible
    }
    if len(currencies) > 1:
        reasons.append(
            "Cross-currency conversion is unsupported: explicit authoritative "
            "rate, date and source are required; no FX was applied."
        )
    if len(delivery) > 1:
        reasons.append(
            "Freight inclusion or exact incoterm/delivery basis differs; "
            "no compatible delivered-price basis."
        )
    ranking = []
    if not reasons:
        ordered = sorted(
            eligible, key=lambda r: (Decimal(r["normalized"]["unit_price"]), r["quote_id"])
        )
        prices = sorted({Decimal(r["normalized"]["unit_price"]) for r in ordered})
        ranking = [
            {
                "quote_id": r["quote_id"],
                "rank": prices.index(Decimal(r["normalized"]["unit_price"])) + 1,
            }
            for r in ordered
        ]
    return {
        "version": CALCULATION_VERSION,
        "status": "COMPARABLE_RECORDED_PRICE" if ranking else "BLOCKED",
        "ranking_eligible": bool(ranking),
        "ranking": ranking,
        "reasons": reasons,
        "rows": rows,
        "requested_unit": unit,
        "requested_quantity": quantity_text,
        "scope": "RECORDED_MERCHANDISE_UNIT_PRICE_ONLY_NOT_LANDED_OR_BEST_SUPPLIER",
        "human_limit": "Price order is advisory, unverified and not a supplier selection, "
        "HUMAN approval, Economics input, provider authorization or permission to execute.",
    }
