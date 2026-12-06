"""Add immutable Sourcing-owned quote comparison history; no existing rows changed."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "20261208_0151"
down_revision = "20261207_0150"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "intelligence_sourcing_quote_comparisons",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "owner_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("rfq_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("idempotency_key", sa.String(180), nullable=False),
        sa.Column("evaluation_fingerprint", sa.String(64), nullable=False),
        sa.Column("dependency_fingerprint", sa.String(64), nullable=False),
        sa.Column("recompute_of", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("evaluated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("owner_id", "idempotency_key", name="uq_sourcing_comparison_key"),
        sa.UniqueConstraint("owner_id", "rfq_id", "version", name="uq_sourcing_comparison_version"),
    )
    op.create_index(
        "ix_sourcing_comparison_scope",
        "intelligence_sourcing_quote_comparisons",
        ["owner_id", "rfq_id", "version"],
    )
    op.execute(
        """CREATE FUNCTION reject_sourcing_comparison_mutation() RETURNS trigger
    LANGUAGE plpgsql AS $$ BEGIN
      RAISE EXCEPTION 'Saved sourcing comparisons are immutable';
    END $$"""
    )
    op.execute(
        """CREATE TRIGGER sourcing_comparison_immutable
    BEFORE UPDATE OR DELETE ON intelligence_sourcing_quote_comparisons
    FOR EACH ROW EXECUTE FUNCTION reject_sourcing_comparison_mutation()"""
    )


def downgrade() -> None:
    op.execute("LOCK TABLE intelligence_sourcing_quote_comparisons IN ACCESS EXCLUSIVE MODE")
    if (
        op.get_bind()
        .execute(sa.text("SELECT 1 FROM intelligence_sourcing_quote_comparisons LIMIT 1"))
        .first()
    ):
        raise RuntimeError("SOURCING_COMPARISON_HISTORY_DOWNGRADE_REFUSED")
    op.drop_table("intelligence_sourcing_quote_comparisons")
    op.execute("DROP FUNCTION reject_sourcing_comparison_mutation()")
