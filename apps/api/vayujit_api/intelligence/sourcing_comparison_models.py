"""Immutable recorded quote-comparison history, not supplier selection authority."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, UniqueConstraint, event
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from vayujit_api.core.database import Base


class SourcingQuoteComparisonSnapshot(Base):
    __tablename__ = "intelligence_sourcing_quote_comparisons"
    __table_args__ = (
        UniqueConstraint("owner_id", "idempotency_key", name="uq_sourcing_comparison_key"),
        UniqueConstraint("owner_id", "rfq_id", "version", name="uq_sourcing_comparison_version"),
        Index("ix_sourcing_comparison_scope", "owner_id", "rfq_id", "version"),
    )
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT")
    )
    # Retained references intentionally have no cascading dependency FK.
    product_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True))
    rfq_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True))
    version: Mapped[int] = mapped_column(Integer)
    idempotency_key: Mapped[str] = mapped_column(String(180))
    evaluation_fingerprint: Mapped[str] = mapped_column(String(64))
    dependency_fingerprint: Mapped[str] = mapped_column(String(64))
    recompute_of: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


@event.listens_for(SourcingQuoteComparisonSnapshot, "before_update")
@event.listens_for(SourcingQuoteComparisonSnapshot, "before_delete")
def reject_snapshot_mutation(mapper: Any, connection: Any, target: Any) -> None:
    raise ValueError("Saved sourcing comparisons are immutable; explicitly recompute a new record.")
