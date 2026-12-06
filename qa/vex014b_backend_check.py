"""Actual sourcing schema/service/ORM behavior, isolated in-memory SQLite only.

No application config/database engine import, PostgreSQL lifecycle or permanent data.
Minimal identity ORM stand-ins; SQLite JSONB/aware-date adapters are test-only.
Production source-contract routes/auth remain covered separately by vex014_backend_check.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.abc
import importlib.util
import json
import sys
import time
import unittest
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import DateTime, String, create_engine, select
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from sqlalchemy.types import TypeDecorator

ROOT = Path(__file__).resolve().parents[1]


class DenyApplication(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname: str, path: Any = None, target: Any = None) -> Any:
        if fullname in {"vayujit_api.main", "vayujit_api.core.config"}:
            raise RuntimeError("APPLICATION_IMPORT_DENIED")
        return None


sys.meta_path.insert(0, DenyApplication())
for name in ["vayujit_api", "vayujit_api.core", "vayujit_api.intelligence", "vayujit_api.products"]:
    package = ModuleType(name)
    package.__path__ = [str(ROOT / "apps/api" / name.replace(".", "/"))]
    sys.modules[name] = package


class Base(DeclarativeBase):
    pass


db_stub = ModuleType("vayujit_api.core.database")
db_stub.Base = Base  # type: ignore[attr-defined]
sys.modules[db_stub.__name__] = db_stub


class Identity(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    owner_id: Mapped[uuid.UUID]


class SupplierIdentity(Base):
    __tablename__ = "intelligence_suppliers"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    owner_id: Mapped[uuid.UUID]


class ProductIdentity(Base):
    __tablename__ = "products"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    owner_id: Mapped[uuid.UUID]


class OpportunityIdentity(Base):
    __tablename__ = "intelligence_opportunities"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    owner_id: Mapped[uuid.UUID]


for name, symbol, cls in [
    ("vayujit_api.intelligence.supplier_models", "Supplier", SupplierIdentity),
    ("vayujit_api.products.models", "Product", ProductIdentity),
    ("vayujit_api.intelligence.models", "IntelligenceOpportunity", OpportunityIdentity),
]:
    module = ModuleType(name)
    setattr(module, symbol, cls)
    sys.modules[name] = module


def load(name: str, file: str) -> Any:
    spec = importlib.util.spec_from_file_location(name, ROOT / file)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


models = load(
    "vayujit_api.intelligence.sourcing_models",
    "apps/api/vayujit_api/intelligence/sourcing_models.py",
)
schemas = load(
    "vayujit_api.intelligence.sourcing_schemas",
    "apps/api/vayujit_api/intelligence/sourcing_schemas.py",
)
service = load(
    "vayujit_api.intelligence.sourcing_service",
    "apps/api/vayujit_api/intelligence/sourcing_service.py",
)


@compiles(JSONB, "sqlite")
def sqlite_jsonb(type_: Any, compiler: Any, **kw: Any) -> str:
    return "JSON"


@compiles(UUID, "sqlite")
def sqlite_uuid(type_: Any, compiler: Any, **kw: Any) -> str:
    return "CHAR(32)"


class AwareDate(TypeDecorator[datetime]):
    impl = String
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Any) -> str | None:
        return value.isoformat() if value is not None else None

    def process_result_value(self, value: str | None, dialect: Any) -> datetime | None:
        return datetime.fromisoformat(value) if value is not None else None


for table in Base.metadata.tables.values():
    for column in table.columns:
        if isinstance(column.type, DateTime):
            column.type = AwareDate()

OWNER, OTHER, RFQ, REQUIREMENT, PRODUCT = [uuid.UUID(int=n) for n in [1, 2, 3, 4, 5]]
PRODUCT = uuid.UUID("10000000-0000-4000-8000-000000000002")
SUPPLIERS = [uuid.UUID(int=n) for n in [21, 22]]
AT = datetime.now(UTC)


def terms(**change: Any) -> dict[str, Any]:
    return {
        "unit": "PIECE",
        "pack_size": 1,
        "pricing": "TIERS",
        "price_tiers": [
            {"quantity": 100, "amount": "10.1001"},
            {"quantity": 500, "amount": "8.0000"},
        ],
        "freight": "EXCLUDED",
        "incoterm": "EXW",
        "delivery_basis": "SYNTHETIC pickup A",
        "lead_time_days": 5,
        "source_note": "SYNTHETIC manual quote, not verified",
        **change,
    }


def request(supplier: int = 0, **change: Any) -> dict[str, Any]:
    return {
        "rfq_id": str(RFQ),
        "supplier_id": str(SUPPLIERS[supplier]),
        "quote_reference": f"SYNTHETIC-{supplier}",
        "quote_date": (AT - timedelta(hours=1)).isoformat(),
        "valid_until": (AT + timedelta(days=2)).isoformat(),
        "currency": "INR",
        "unit_price": "12.3456",
        "moq": 50,
        "idempotency_key": f"synthetic-key-{supplier}",
        "commercial_terms": terms(),
        "expected_previous_version": 0,
        "evidence_refs": ["synthetic:unverified"],
        **change,
    }


class Store:
    def __init__(self, *, engine: Any = None) -> None:
        self.engine = engine or create_engine(
            "sqlite+pysqlite:///:memory:",
            poolclass=StaticPool,
            connect_args={"check_same_thread": False},
        )
        tables = [
            Identity.__table__,
            SupplierIdentity.__table__,
            ProductIdentity.__table__,
            OpportunityIdentity.__table__,
        ]
        tables += [
            getattr(models, n).__table__
            for n in [
                "SourcingRequirement",
                "SourcingRequirementVersion",
                "RequestForQuote",
                "RFQSupplier",
                "SupplierQuote",
                "SupplierQuoteVersion",
                "SupplierQuoteLine",
            ]
        ]
        Base.metadata.create_all(self.engine, tables=tables)
        self.owner = SimpleNamespace(id=OWNER)
        with Session(self.engine) as db:
            db.add_all(
                [
                    Identity(id=OWNER, owner_id=OWNER),
                    SupplierIdentity(id=SUPPLIERS[0], owner_id=OWNER),
                    SupplierIdentity(id=SUPPLIERS[1], owner_id=OWNER),
                ]
            )
            db.add(ProductIdentity(id=PRODUCT, owner_id=OWNER))
            db.add(
                models.SourcingRequirement(
                    id=REQUIREMENT,
                    owner_id=OWNER,
                    product_id=PRODUCT,
                    idempotency_key="synthetic-requirement",
                    payload={},
                )
            )
            db.add(
                models.SourcingRequirementVersion(
                    requirement_id=REQUIREMENT,
                    owner_id=OWNER,
                    version=1,
                    payload={"target_quantity": "100", "target_unit": "PIECE"},
                )
            )
            db.add(
                models.RequestForQuote(
                    id=RFQ,
                    owner_id=OWNER,
                    requirement_id=REQUIREMENT,
                    requirement_version=1,
                    title="SYNTHETIC pricing",
                    idempotency_key="synthetic-rfq",
                )
            )
            db.add_all(
                [models.RFQSupplier(owner_id=OWNER, rfq_id=RFQ, supplier_id=s) for s in SUPPLIERS]
            )
            db.commit()

    def save(self, body: dict[str, Any], owner: Any = None) -> dict[str, Any]:
        data = schemas.QuoteCreate.model_validate(body)
        with Session(self.engine) as db:
            row = service.create_quote(db, owner or self.owner, data)
            return service.dump(row)

    def compare(self, owner: Any = None) -> dict[str, Any]:
        with Session(self.engine) as db:
            return service.compare_quotes(db, owner or self.owner, RFQ)

    def quantity(self, value: Any, unit: Any = "PIECE") -> None:
        # Test-only fixture mutation, never an exposed application operation.
        with Session(self.engine) as db:
            row = db.scalar(select(models.SourcingRequirementVersion))
            row.payload = {"target_quantity": value, "target_unit": unit}
            db.commit()


class Behavior(unittest.TestCase):
    def setUp(self) -> None:
        self.store = Store()

    def tearDown(self) -> None:
        self.store.engine.dispose()

    def pair(self, **second: Any) -> dict[str, Any]:
        self.store.save(request())
        self.store.save(request(1, **second))
        return self.store.compare()["recorded_price_comparison"]

    def test_actual_save_read_new_session_originals_and_tied_price_order(self) -> None:
        result = self.pair()
        self.assertTrue(result["ranking_eligible"])
        self.assertEqual([r["rank"] for r in result["ranking"]], [1, 1])
        self.assertEqual(result["rows"][0]["normalized"]["unit_price"], "10.1001")
        self.assertEqual(
            result["rows"][0]["normalized"]["requested_quantity_total"], "1010.01000000"
        )
        original = self.store.compare()["rows"][0]["original"]
        self.assertEqual(original["unit_price"], "12.3456")
        self.assertEqual(original["evidence_refs"], ["synthetic:unverified"])

    def test_quantity_tier_boundaries_and_moq(self) -> None:
        self.pair()
        for quantity, expected in [
            (1, None),
            (49, None),
            (50, None),
            (99, None),
            (100, "10.1001"),
            (101, "10.1001"),
            (499, "10.1001"),
            (500, "8.0000"),
            (501, "8.0000"),
        ]:
            with self.subTest(quantity=quantity):
                self.store.quantity(quantity)
                r = self.store.compare()["recorded_price_comparison"]
                n = r["rows"][0]["normalized"]
                self.assertEqual(n["unit_price"] if n else None, expected)
                self.assertEqual(r["ranking_eligible"], expected is not None)

    def test_empty_single_and_legacy_missing_terms(self) -> None:
        self.assertFalse(self.store.compare()["recorded_price_comparison"]["ranking_eligible"])
        self.store.save(request(commercial_terms=None, expected_previous_version=None))
        r = self.store.compare()
        self.assertFalse(r["comparable"])
        self.assertIn("Legacy", " ".join(r["recorded_price_comparison"]["rows"][0]["reasons"]))

    def test_units_packs_and_unknown_basis(self) -> None:
        for change in [
            {"unit": "KG"},
            {"unit": "PACK", "pack_size": 10},
            {"pack_size": None},
            {"unit": None},
            {"lead_time_days": None},
            {"freight": "UNKNOWN"},
        ]:
            with self.subTest(change=change):
                store = Store()
                try:
                    store.save(request())
                    store.save(request(1, commercial_terms=terms(**change)))
                    self.assertFalse(
                        store.compare()["recorded_price_comparison"]["ranking_eligible"]
                    )
                finally:
                    store.engine.dispose()

    def test_fx_delivery_and_freight_mismatches_do_not_rank(self) -> None:
        r = self.pair(currency="USD")
        self.assertFalse(r["ranking_eligible"])
        self.assertIn("rate, date and source", " ".join(r["reasons"]))
        for change in [
            {"delivery_basis": "SYNTHETIC pickup B"},
            {"freight": "INCLUDED"},
            {"incoterm": "FOB"},
        ]:
            self.store.engine.dispose()
            self.store = Store()
            self.assertFalse(self.pair(commercial_terms=terms(**change))["ranking_eligible"])

    def test_expiry_latest_version_does_not_reactivate_cheap_older_terms(self) -> None:
        self.pair()
        self.store.save(
            request(
                idempotency_key="synthetic-v2",
                expected_previous_version=1,
                valid_until=(AT - timedelta(minutes=1)).isoformat(),
            )
        )
        r = self.store.compare()["recorded_price_comparison"]
        self.assertFalse(r["ranking_eligible"])
        self.assertTrue(any("expired" in " ".join(row["reasons"]) for row in r["rows"]))

    def test_schema_ambiguous_tiers_precision_reserved_payload(self) -> None:
        for change in [
            {"price_tiers": [{"quantity": 100, "amount": "1"}, {"quantity": 100, "amount": "2"}]},
            {"price_tiers": [{"quantity": 500, "amount": "1"}, {"quantity": 100, "amount": "2"}]},
            {"price_tiers": []},
            {"source_note": "  "},
        ]:
            with self.subTest(change=change), self.assertRaises(ValidationError):
                schemas.QuoteCreate.model_validate(request(commercial_terms=terms(**change)))
        for change in [
            {"unit_price": "0.12345"},
            {"unit_price": "NaN"},
            {"payload": {"recorded_commercial_terms_v1": {}}},
        ]:
            with self.subTest(change=change), self.assertRaises(ValidationError):
                schemas.QuoteCreate.model_validate(request(**change))

    def test_replay_and_changed_terms_conflict_no_duplicate_snapshot(self) -> None:
        body = request()
        first = self.store.save(body)
        self.assertEqual(first["id"], self.store.save(body)["id"])
        self.assertEqual(
            first["id"], self.store.save({**body, "expected_previous_version": 1})["id"]
        )
        with self.assertRaises(HTTPException) as caught:
            self.store.save(request(commercial_terms=terms(lead_time_days=7)))
        self.assertEqual(caught.exception.status_code, 409)
        with Session(self.store.engine) as db:
            self.assertEqual(len(list(db.scalars(select(models.SupplierQuoteVersion)))), 1)

    def test_historical_numeric_snapshot_replays_without_new_default_fields(self) -> None:
        body = request(commercial_terms=None, expected_previous_version=None)
        saved = self.store.save(body)
        with Session(self.store.engine) as db:
            row = db.scalar(select(models.SupplierQuoteVersion))
            old = dict(row.snapshot)
            old["unit_price"] = 12.3456
            row.snapshot = old
            db.commit()
        self.assertEqual(self.store.save(body)["id"], saved["id"])

    def test_extra_quoted_charges_preserved_but_not_silently_normalized(self) -> None:
        r = self.pair(
            lines=[
                {
                    "kind": "freight",
                    "amount": 12.3456,
                    "currency": "INR",
                    "description": "synthetic original charge",
                }
            ]
        )
        self.assertFalse(r["ranking_eligible"])
        self.assertTrue(any("line charges" in " ".join(row["reasons"]) for row in r["rows"]))
        original = self.store.compare()["rows"][1]["original"]
        self.assertEqual(original["recorded_lines"][0]["amount"], "12.3456")

    def test_original_precision_preserved_and_storage_drift_fails_closed(self) -> None:
        self.pair()
        first = self.store.compare()["input_fingerprint"]
        saved = self.store.save(
            request(
                idempotency_key="synthetic-change",
                expected_previous_version=1,
                unit_price="12345678901234.5678",
                commercial_terms=terms(pricing="FLAT", price_tiers=[]),
            )
        )
        self.assertEqual(
            saved["payload"]["recorded_commercial_terms_v1"]["original_unit_price"],
            "12345678901234.5678",
        )
        # SQLite Numeric uses the dialect's binary conversion internally: this is
        # intentionally not evidence of PostgreSQL large-Decimal storage precision.
        comparison = self.store.compare()
        self.assertNotEqual(first, comparison["input_fingerprint"])
        if str(saved["unit_price"]) != "12345678901234.5678":
            current = next(
                row
                for row in comparison["recorded_price_comparison"]["rows"]
                if row["quote_id"] == str(saved["id"])
            )
            self.assertFalse(current["eligible"])
            self.assertIn("differs from stored", " ".join(current["reasons"]))

    def test_sequential_stale_updates_and_exact_replay(self) -> None:
        first = self.store.save(request())
        with self.assertRaises(HTTPException) as caught:
            self.store.save(request(idempotency_key="synthetic-stale"))
        self.assertEqual(caught.exception.status_code, 409)
        self.assertEqual(self.store.save(request())["id"], first["id"])
        saved = self.store.save(
            request(idempotency_key="synthetic-v2", expected_previous_version=1)
        )
        self.assertEqual(saved["version"], 2)

    def test_owner_and_rfq_membership_checks_execute(self) -> None:
        with self.assertRaises(HTTPException) as caught:
            self.store.save(request(), SimpleNamespace(id=OTHER))
        self.assertEqual(caught.exception.status_code, 404)
        self.store.save(request())
        with self.assertRaises(HTTPException):
            self.store.compare(SimpleNamespace(id=OTHER))

    def test_flat_zero_and_exact_decimal_total(self) -> None:
        r = self.pair(commercial_terms=terms(pricing="FLAT", price_tiers=[]), unit_price="0.0000")
        zero = next(row for row in r["rows"] if row["normalized"]["unit_price"] == "0.0000")
        self.assertEqual(zero["normalized"]["requested_quantity_total"], "0.00000000")
        self.assertEqual(r["ranking"][0]["quote_id"], zero["quote_id"])

    def test_missing_target_unit_unknown_validity_and_malformed_saved_terms(self) -> None:
        self.pair()
        self.store.quantity(100, None)
        self.assertFalse(self.store.compare()["recorded_price_comparison"]["ranking_eligible"])

    def test_explicit_terms_reject_ambiguous_timezone_and_malformed_target_unit(self) -> None:
        with self.assertRaises(ValidationError):
            schemas.QuoteCreate.model_validate(request(valid_until="2026-12-01T10:00:00"))
        self.pair()
        self.store.quantity(100, ["PIECE"])
        self.assertFalse(self.store.compare()["recorded_price_comparison"]["ranking_eligible"])
        self.store.quantity(100)
        with Session(self.store.engine) as db:
            row = db.scalar(select(models.SupplierQuote))
            row.valid_until = None
            row.payload = {"recorded_commercial_terms_v1": {"terms": {"source_note": "bad"}}}
            db.commit()
        self.assertFalse(self.store.compare()["recorded_price_comparison"]["ranking_eligible"])


def app_for(store: Store) -> FastAPI:
    app = FastAPI()

    @app.post("/api/v1/intelligence/sourcing/quotes", status_code=201)
    def save(data: schemas.QuoteCreate) -> Any:
        return store.save(data.model_dump(mode="json"))

    @app.get("/api/v1/intelligence/sourcing/rfqs/{rfq_id}/compare")
    def compare(rfq_id: uuid.UUID) -> Any:
        if rfq_id != RFQ:
            raise HTTPException(404, "Synthetic RFQ unavailable")
        return store.compare()

    @app.get("/api/v1/intelligence/sourcing/quotes")
    def quotes() -> Any:
        with Session(store.engine) as db:
            return {"items": [service.dump(r) for r in db.scalars(select(models.SupplierQuote))]}

    @app.get("/fixture-ready")
    def ready() -> Any:
        return {"mode": "SYNTHETIC_SQLITE_ONLY_NO_REAL_AUTH", "rfq_id": str(RFQ)}

    return app


class AdapterBehavior(unittest.TestCase):
    def test_request_validation_real_service_save_and_read_route_adapter(self) -> None:
        store = Store()
        try:
            with TestClient(app_for(store)) as client:
                self.assertEqual(
                    client.post(
                        "/api/v1/intelligence/sourcing/quotes", json=request(unit_price="1.12345")
                    ).status_code,
                    422,
                )
                self.assertEqual(
                    client.post("/api/v1/intelligence/sourcing/quotes", json=request()).status_code,
                    201,
                )
                self.assertEqual(
                    client.get(f"/api/v1/intelligence/sourcing/rfqs/{RFQ}/compare").status_code, 200
                )
                self.assertEqual(
                    client.post(
                        "/api/v1/intelligence/sourcing/quotes",
                        json=request(idempotency_key="synthetic-stale"),
                    ).status_code,
                    409,
                )
        finally:
            store.engine.dispose()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--serve", type=int)
    options = args.parse_args()
    if options.serve:
        import uvicorn

        store = Store()
        try:
            uvicorn.run(
                app_for(store),
                host="127.0.0.1",
                port=options.serve,
                log_level="critical",
                access_log=False,
            )
        finally:
            store.engine.dispose()
    else:
        result = unittest.TextTestRunner().run(
            unittest.defaultTestLoader.loadTestsFromModule(sys.modules[__name__])
        )
        out = ROOT / "tmp/qa-vex014b-evidence" / f"backend-{int(time.time()*1000)}"
        out.mkdir(parents=True, exist_ok=True)
        report = {
            "tests": result.testsRun,
            "failures": len(result.failures),
            "errors": len(result.errors),
            "scope": "ACTUAL_SCHEMA_SERVICE_SQLALCHEMY_SQLITE_MEMORY_BEHAVIOR; "
            "IDENTITY_STAND_INS; NO_POSTGRESQL_OR_REAL_AUTH",
            "database": "sqlite+pysqlite:///:memory:",
            "application_config_imported": False,
            "test_database_module": "ISOLATED_BASE_STUB_ONLY",
            "source_sha256": {},
        }
        for file in [
            "sourcing_schemas.py",
            "sourcing_service.py",
            "quote_commercial_terms.py",
            "recorded_quote_normalization.py",
            "legacy_quote_comparability.py",
        ]:
            relative = "apps/api/vayujit_api/intelligence/" + file
            report["source_sha256"][relative] = hashlib.sha256(
                (ROOT / relative).read_bytes()
            ).hexdigest()
        (out / "report.json").write_text(json.dumps(report, indent=2), encoding="utf8")
        print(
            json.dumps(
                {
                    "report": str(out / "report.json"),
                    "tests": result.testsRun,
                    "failures": len(result.failures),
                    "errors": len(result.errors),
                }
            )
        )
        sys.exit(0 if result.wasSuccessful() else 1)
