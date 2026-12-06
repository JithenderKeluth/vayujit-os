"""Explicit seller-recorded quote basis. Not verified supplier or landed-cost evidence."""

from __future__ import annotations

from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

TERMS_KEY = "recorded_commercial_terms_v1"
CALCULATION_VERSION = "recorded-unit-price-identity-v1"
Unit = Literal["PIECE", "KG", "LITRE", "METRE", "PACK"]


class PriceTier(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quantity: int = Field(strict=True, gt=0, le=1000000000)
    amount: Decimal = Field(ge=0, max_digits=18, decimal_places=4, allow_inf_nan=False)


class RecordedCommercialTerms(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema_version: Literal["recorded-commercial-terms-v1"] = "recorded-commercial-terms-v1"
    unit: Unit | None = None
    pack_size: int | None = Field(default=None, strict=True, gt=0, le=1000000)
    pricing: Literal["FLAT", "TIERS"] | None = None
    price_tiers: list[PriceTier] = Field(default_factory=list, max_length=50)
    freight: Literal["INCLUDED", "EXCLUDED", "UNKNOWN"] = "UNKNOWN"
    incoterm: Literal["EXW", "FCA", "FOB", "CFR", "CIF", "DAP", "DDP"] | None = None
    delivery_basis: str | None = Field(default=None, min_length=1, max_length=240)
    lead_time_days: int | None = Field(default=None, strict=True, ge=0, le=3650)
    source_note: str = Field(min_length=3, max_length=2000)

    @model_validator(mode="after")
    def unambiguous_tiers(self) -> RecordedCommercialTerms:
        thresholds = [tier.quantity for tier in self.price_tiers]
        if thresholds != sorted(set(thresholds)):
            raise ValueError("Tier thresholds must be unique and strictly increasing.")
        if self.pricing == "FLAT" and thresholds:
            raise ValueError("FLAT pricing cannot contain tiers.")
        if self.pricing == "TIERS" and not thresholds:
            raise ValueError("TIERS pricing needs at least one inclusive quantity threshold.")
        if not self.source_note.strip():
            raise ValueError("Record the original quote or evidence reference.")
        if self.delivery_basis is not None and not self.delivery_basis.strip():
            raise ValueError("Delivery basis must not be blank.")
        return self
