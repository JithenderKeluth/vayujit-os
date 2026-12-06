"""Actual economic linkage/ORM behavior on isolated SQLite; no PostgreSQL/auth proof."""

from __future__ import annotations

import copy
import ast
import argparse
import importlib.util
import json
import sys
import time
import unittest
import uuid
from datetime import timedelta
from decimal import Decimal
from decimal import ROUND_HALF_UP, InvalidOperation
from collections.abc import Mapping
from pathlib import Path
from types import ModuleType, SimpleNamespace

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import CheckConstraint, Column, DateTime, Table, select
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "vex014c_fixture", ROOT / "qa/vex014c_backend_check.py"
)
C = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = C
spec.loader.exec_module(C)
B = C.B
identity = ModuleType("vayujit_api.identity.models")
identity.User = B.Identity
sys.modules[identity.__name__] = identity
# Ambient identity/evidence stand-ins only; economic/source ORM/service are actual source.
B.sys.modules["vayujit_api.intelligence.supplier_models"].SupplierEvidence = B.SupplierIdentity
scenario = ModuleType("vayujit_api.intelligence.scenario_models")
scenario.SourcingScenario = B.OpportunityIdentity
sys.modules[scenario.__name__] = scenario
M = B.load(
    "vayujit_api.intelligence.economic_models",
    "apps/api/vayujit_api/intelligence/economic_models.py",
)
S = B.load(
    "vayujit_api.intelligence.economic_schemas",
    "apps/api/vayujit_api/intelligence/economic_schemas.py",
)
E = B.load(
    "vayujit_api.intelligence.economic_service",
    "apps/api/vayujit_api/intelligence/economic_service.py",
)
L = B.load(
    "vayujit_api.intelligence.economic_quote_linkage",
    "apps/api/vayujit_api/intelligence/economic_quote_linkage.py",
)
X = B.load(
    "vayujit_api.intelligence.cross_marketplace_models",
    "apps/api/vayujit_api/intelligence/cross_marketplace_models.py",
)


@compiles(CheckConstraint, "sqlite")
def check_sqlite(constraint, compiler, **kw):
    # PostgreSQL regex constraints unavailable in SQLite; schema validation tested separately.
    return (
        "CHECK (1)"
        if "~" in str(constraint.sqltext)
        else compiler.visit_check_constraint(constraint, **kw)
    )


for table in list(B.Base.metadata.tables.values()):
    for column in table.columns:
        if isinstance(column.type, DateTime):
            column.type = B.AwareDate()
for table in list(B.Base.metadata.tables.values()):
    for fk in table.foreign_keys:
        name = fk.target_fullname.split(".")[0]
        if name not in B.Base.metadata.tables:
            Table(
                name,
                B.Base.metadata,
                Column("id", B.UUID(as_uuid=True), primary_key=True),
            )


class Store(C.Store):
    def add(self, supplier=0, **changes):
        return self.save(B.request(supplier, **changes))

    def __init__(self):
        super().__init__()
        for cls in [
            X.CrossMarketplaceSupplier,
            X.CrossMarketplaceSupplierLink,
            M.EconomicContext,
            M.EconomicQuoteInput,
            M.EconomicCostComponent,
            M.EconomicAssumption,
            M.EconomicInputSnapshot,
            M.EconomicSnapshotComponent,
        ]:
            cls.__table__.create(self.engine)
        self.quote = self.add()
        self.add(1)
        self.comparison = self.save_comparison()
        with Session(self.engine) as db:
            self.context = M.EconomicContext(
                owner_id=B.OWNER,
                product_id=B.PRODUCT,
                supplier_id=B.SUPPLIERS[0],
                target_quantity=Decimal(100),
                quantity_unit="PIECE",
                base_currency="INR",
                idempotency_key="synthetic-economic",
            )
            db.add(self.context)
            db.commit()
            db.refresh(self.context)
            db.expunge(self.context)

    def body(self, *args, **kw):
        return super().body(*args, **kw)

    def request(self, **source):
        return {
            "context_id": str(self.context.id),
            "supplier_quote_id": self.quote["id"],
            "idempotency_key": "linked-one",
            "recorded_source": {
                "comparison_id": self.comparison["id"],
                "quote_version": 1,
                "expected_context_version": 1,
                "confirmed": True,
                **source,
            },
        }

    def import_input(self, request=None, owner=None):
        with Session(self.engine) as db:
            row, replay = E.create_quote(
                db,
                owner or self.owner,
                S.EconomicQuoteInputCreate.model_validate(request or self.request()),
            )
            result = L.quote_view(
                db, owner or self.owner, db.get(M.EconomicContext, self.context.id), row
            )
            return result, replay

    def snapshot(self):
        with Session(self.engine) as db:
            row, _ = E.create_snapshot(db, self.owner, self.context.id)
            return copy.deepcopy(row.payload)


class Tests(unittest.TestCase):
    def setUp(self):
        self.store = Store()

    def tearDown(self):
        self.store.engine.dispose()

    def test_exact_terms_and_originals(self):
        row, replay = self.store.import_input()
        self.assertFalse(replay)
        self.assertEqual(row["recorded_link_status"]["status"], "CURRENT")
        self.assertEqual(row["unit_price"], Decimal("10.1001"))
        link = row["metadata_json"][L.KEY]
        self.assertEqual(link["quote_id"], str(self.store.quote["id"]))
        self.assertEqual(link["quote_version"], 1)
        self.assertEqual(link["comparison_id"], self.store.comparison["id"])
        self.assertEqual(link["original"]["evidence_refs"], ["synthetic:unverified"])

    def test_override_zero_preserves_source_and_reason(self):
        row, _ = self.store.import_input(
            self.store.request(
                unit_price_override="0", override_reason="Explicit synthetic assumption"
            )
        )
        self.assertEqual(row["provenance"], "ASSUMED")
        self.assertEqual(row["unit_price"], 0)
        self.assertEqual(row["metadata_json"][L.KEY]["normalized"]["unit_price"], "10.1001")
        self.assertEqual(row["metadata_json"][L.KEY]["override"]["value"], "0")

    def test_override_without_reason_rejected(self):
        with self.assertRaises(ValidationError):
            S.EconomicQuoteInputCreate.model_validate(self.store.request(unit_price_override="12"))

    def test_unconfirmed_and_forged_envelope_rejected(self):
        for body in [
            self.store.request(confirmed=False),
            {**self.store.request(), "metadata_json": {L.KEY: {}}},
            {**self.store.request(), "unit_price": "2", "currency": "INR"},
        ]:
            with self.assertRaises(ValidationError):
                S.EconomicQuoteInputCreate.model_validate(body)

    def test_exact_replay_and_conflict(self):
        row, _ = self.store.import_input()
        again, replay = self.store.import_input()
        self.assertTrue(replay)
        self.assertEqual(row["id"], again["id"])
        with self.assertRaises(HTTPException) as exc:
            self.store.import_input(
                self.store.request(unit_price_override="2", override_reason="Changed")
            )
        self.assertEqual(exc.exception.status_code, 409)

    def test_wrong_version_or_source_scope(self):
        for changes in [
            {"quote_version": 2},
            {"expected_context_version": 2},
            {"comparison_id": str(uuid.uuid4())},
        ]:
            with self.assertRaises(HTTPException):
                self.store.import_input(self.store.request(**changes))

    def test_owner_isolation(self):
        with self.assertRaises(HTTPException) as exc:
            self.store.import_input(owner=SimpleNamespace(id=B.OTHER))
        self.assertEqual(exc.exception.status_code, 404)

    def test_wrong_supplier_quantity_currency(self):
        for field, value in [
            ("supplier_id", B.SUPPLIERS[1]),
            ("target_quantity", Decimal(101)),
            ("quantity_unit", "KG"),
            ("base_currency", "USD"),
        ]:
            with Session(self.store.engine) as db:
                ctx = db.get(M.EconomicContext, self.store.context.id)
                old = getattr(ctx, field)
                setattr(ctx, field, value)
                db.commit()
            with self.assertRaises(HTTPException):
                self.store.import_input()
            with Session(self.store.engine) as db:
                setattr(db.get(M.EconomicContext, self.store.context.id), field, old)
                db.commit()

    def test_quote_change_stale_without_mutating_history(self):
        row, _ = self.store.import_input()
        before = self.store.snapshot()
        self.store.add(0, idempotency_key="new-quote", expected_previous_version=1, unit_price="13")
        after = self.store.snapshot()
        self.assertEqual(after["quotes"][0]["freshness"], "STALE")
        self.assertEqual(before["quotes"][0]["freshness"], "CURRENT")
        self.assertEqual(before["quotes"][0]["metadata_json"], after["quotes"][0]["metadata_json"])
        with self.assertRaises(HTTPException):
            self.store.import_input(
                {
                    **self.store.request(),
                    "idempotency_key": "new-import",
                    "recorded_source": {
                        **self.store.request()["recorded_source"],
                        "expected_context_version": 2,
                    },
                }
            )

    def test_explicit_refresh_preserves_old_override(self):
        first, _ = self.store.import_input(
            self.store.request(unit_price_override="9.25", override_reason="Seller scenario")
        )
        new = self.store.add(
            0, idempotency_key="new-quote", expected_previous_version=1, unit_price="14"
        )
        fresh = self.store.save_comparison(
            {
                **self.store.body("new-comparison"),
                "recompute_of": self.store.comparison["id"],
            }
        )
        request = self.store.request(
            expected_context_version=2,
            supersedes_input_id=str(first["id"]),
            comparison_id=fresh["id"],
            quote_version=2,
        )
        request.update(supplier_quote_id=new["id"], idempotency_key="refresh-import")
        second, _ = self.store.import_input(request)
        payload = self.store.snapshot()
        self.assertEqual(len(payload["quotes"]), 1)
        self.assertEqual(len(payload["quote_history"]), 2)
        self.assertEqual(payload["quotes"][0]["id"], str(second["id"]))
        old = next(r for r in payload["quote_history"] if r["id"] == str(first["id"]))
        self.assertEqual(old["metadata_json"][L.KEY]["override"]["value"], "9.25")

    def test_legacy_reference_requires_review_and_explicit_replacement(self):
        with Session(self.store.engine) as db:
            row, _ = E.create_quote(
                db,
                self.store.owner,
                S.EconomicQuoteInputCreate.model_validate(
                    {
                        "context_id": str(self.store.context.id),
                        "supplier_quote_id": self.store.quote["id"],
                        "unit_price": "12",
                        "currency": "INR",
                        "unit_basis": "PER_UNIT",
                        "freshness": "CURRENT",
                        "idempotency_key": "legacy",
                    }
                ),
            )
            legacy_id = row.id
        snapshot = self.store.snapshot()
        self.assertEqual(snapshot["quotes"][0]["recorded_link_status"]["status"], "UNKNOWN")
        self.assertEqual(snapshot["quotes"][0]["freshness"], "STALE")
        with self.assertRaises(HTTPException):
            self.store.import_input()
        self.store.import_input(self.store.request(supersedes_input_id=str(legacy_id)))
        self.assertEqual(len(self.store.snapshot()["quotes"]), 1)

    def test_stale_expected_context_after_another_save(self):
        first, _ = self.store.import_input()
        request = self.store.request(supersedes_input_id=str(first["id"]))
        request["idempotency_key"] = "another-editor"
        with self.assertRaises(HTTPException) as exc:
            self.store.import_input(request)
        self.assertEqual(exc.exception.status_code, 409)

    def test_canonical_supplier_mapping(self):
        with Session(self.store.engine) as db:
            canonical = X.CrossMarketplaceSupplier(
                owner_id=B.OWNER,
                canonical_key="synthetic",
                display_name="SYNTHETIC",
                created_at=B.AT,
                updated_at=B.AT,
            )
            db.add(canonical)
            db.flush()
            db.add(
                X.CrossMarketplaceSupplierLink(
                    owner_id=B.OWNER,
                    canonical_supplier_id=canonical.id,
                    supplier_id=B.SUPPLIERS[0],
                    created_at=B.AT,
                )
            )
            ctx = db.get(M.EconomicContext, self.store.context.id)
            ctx.canonical_supplier_id = canonical.id
            ctx.supplier_id = None
            db.commit()
        self.assertEqual(self.store.import_input()[0]["recorded_link_status"]["status"], "CURRENT")

    def test_expired_source_cannot_be_bypassed_by_override(self):
        self.store.add(
            0,
            idempotency_key="expired",
            expected_previous_version=1,
            valid_until=B.AT - timedelta(days=1),
        )
        fresh = self.store.save_comparison(self.store.body("expired-comparison"))
        with self.assertRaises(HTTPException):
            self.store.import_input(
                self.store.request(
                    comparison_id=fresh["id"],
                    quote_version=2,
                    unit_price_override="1",
                    override_reason="Cannot bypass expiry",
                )
            )

    def test_product_cost_precedence_is_explicit(self):
        with Session(self.store.engine) as db:
            db.add(
                M.EconomicCostComponent(
                    owner_id=B.OWNER,
                    context_id=self.store.context.id,
                    category="PRODUCT_COST",
                    amount=Decimal("15"),
                    currency="INR",
                    unit_basis="PER_UNIT",
                    provenance="ASSUMED",
                    assumption_reason="Synthetic existing cost",
                    fingerprint="a" * 64,
                )
            )
            db.commit()
        with self.assertRaises(HTTPException) as exc:
            self.store.import_input()
        self.assertIn("PRODUCT_COST", exc.exception.detail)

    def test_context_change_marks_link_stale_without_rewriting_history(self):
        self.store.import_input()
        before = self.store.snapshot()
        with Session(self.store.engine) as db:
            ctx = db.get(M.EconomicContext, self.store.context.id)
            ctx.target_quantity = Decimal("101")
            ctx.version += 1
            db.commit()
        after = self.store.snapshot()
        self.assertEqual(after["quotes"][0]["recorded_link_status"]["status"], "STALE")
        self.assertEqual(before["quotes"][0]["metadata_json"], after["quotes"][0]["metadata_json"])

    def test_existing_calculator_preserves_exact_linkage_and_stale_warning(self):
        # Execute actual pure calculator functions, excluding runtime imports/settings.
        file = ROOT / "apps/api/vayujit_api/intelligence/economic_calculation_service.py"
        tree = ast.parse(file.read_text(encoding="utf-8"))
        names = {
            "_decimal",
            "_money",
            "_upper",
            "_json",
            "_lineage",
            "_line",
            "_evaluate_source",
            "_apply_fx",
            "_freight_line",
            "_calculate",
        }
        nodes = [
            ast.ImportFrom(module="__future__", names=[ast.alias(name="annotations")], level=0)
        ]
        nodes += [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names]
        nodes += [
            n
            for n in tree.body
            if isinstance(n, ast.Assign)
            and any(
                isinstance(t, ast.Name) and t.id in {"SUPPORTED_BASES", "STORAGE_QUANTUM"}
                for t in n.targets
            )
        ]
        ns = {
            "Decimal": Decimal,
            "ROUND_HALF_UP": ROUND_HALF_UP,
            "InvalidOperation": InvalidOperation,
            "Mapping": Mapping,
            "uuid": uuid,
        }
        exec(
            compile(
                ast.fix_missing_locations(ast.Module(body=nodes, type_ignores=[])),
                str(file),
                "exec",
            ),
            ns,
        )
        self.store.import_input()
        payload = self.store.snapshot()
        first = ns["_calculate"](
            SimpleNamespace(payload=payload, completeness=payload["completeness"]),
            SimpleNamespace(),
            [],
        )
        self.assertEqual(first["per_unit_cost"], Decimal("10.10010000"))
        self.assertEqual(
            first["lines"][0]["lineage"]["recorded_quote"]["comparison_id"],
            self.store.comparison["id"],
        )
        # Arbitrary legacy component metadata cannot claim canonical quote lineage.
        self.assertNotIn("recorded_quote", ns["_lineage"]("component", payload["quotes"][0]))
        invalid = copy.deepcopy(payload["quotes"][0])
        invalid["metadata_json"][L.KEY]["schema"] = "unrecognized"
        self.assertNotIn("recorded_quote", ns["_lineage"]("quote", invalid))
        self.store.add(0, idempotency_key="calc-edit", expected_previous_version=1, unit_price="14")
        stale = self.store.snapshot()
        self.assertEqual(stale["completeness"], "PARTIAL")
        second = ns["_calculate"](
            SimpleNamespace(payload=stale, completeness=stale["completeness"]),
            SimpleNamespace(),
            [],
        )
        self.assertEqual(second["status"], "PARTIAL")
        self.assertIn("Calculation includes stale inputs.", second["warnings"])
        self.assertEqual(second["per_unit_cost"], first["per_unit_cost"])


def app_for(store):
    app = C.app_for(store)

    @app.get("/__qa/linkage")
    def ids():
        return {
            "context": str(store.context.id),
            "comparison": store.comparison["id"],
            "quote": str(store.quote["id"]),
            "product": str(B.PRODUCT),
            "rfq": str(B.RFQ),
            "supplier": "10000000-0000-4000-8000-000000000003",
            "source_supplier": str(B.SUPPLIERS[0]),
        }

    @app.get("/api/v1/intelligence/sourcing-economics/contexts/{id}")
    def context(id: uuid.UUID):
        with Session(store.engine) as db:
            ctx = E._owned(db, M.EconomicContext, B.OWNER, id, "Economic context")
            rows = list(
                db.scalars(
                    select(M.EconomicQuoteInput).where(
                        M.EconomicQuoteInput.context_id == ctx.id,
                        M.EconomicQuoteInput.owner_id == B.OWNER,
                    )
                )
            )
            selected, history = L.selected_views(db, store.owner, ctx, rows)
            return {
                "context": B.service.dump(ctx),
                "quotes": selected,
                "quote_history": history,
            }

    @app.post("/api/v1/intelligence/sourcing-economics/quotes", status_code=201)
    def quote(data: S.EconomicQuoteInputCreate):
        with Session(store.engine) as db:
            row, reused = E.create_quote(db, store.owner, data)
            return {"quote": B.service.dump(row), "idempotent_reuse": reused}

    @app.post("/api/v1/intelligence/sourcing-economics/snapshots", status_code=201)
    def snapshot(context_id: uuid.UUID):
        with Session(store.engine) as db:
            row, reused = E.create_snapshot(db, store.owner, context_id)
            return {"snapshot": B.service.dump(row), "idempotent_reuse": reused}

    @app.get("/api/v1/intelligence/sourcing-economics/snapshots/{id}")
    def snapshot_read(id: uuid.UUID):
        with Session(store.engine) as db:
            return {
                "snapshot": B.service.dump(
                    E._owned(db, M.EconomicInputSnapshot, B.OWNER, id, "Snapshot")
                )
            }

    return app


if __name__ == "__main__" and "--serve" in sys.argv:
    import uvicorn

    store = Store()
    op = uuid.UUID("10000000-0000-4000-8000-000000000001")
    with Session(store.engine) as db:
        cid = uuid.UUID("10000000-0000-4000-8000-000000000003")
        db.add(
            X.CrossMarketplaceSupplier(
                id=cid,
                owner_id=B.OWNER,
                canonical_key="synthetic-browser",
                display_name="SYNTHETIC canonical identity stand-in",
                created_at=B.AT,
                updated_at=B.AT,
            )
        )
        db.add(
            X.CrossMarketplaceSupplierLink(
                owner_id=B.OWNER,
                canonical_supplier_id=cid,
                supplier_id=B.SUPPLIERS[0],
                created_at=B.AT,
            )
        )
        row = db.get(M.EconomicContext, store.context.id)
        row.product_opportunity_id = op
        row.canonical_supplier_id = cid
        row.supplier_id = None
        db.commit()
    try:
        uvicorn.run(
            app_for(store),
            host="127.0.0.1",
            port=int(sys.argv[-1]),
            log_level="critical",
            access_log=False,
        )
    finally:
        store.engine.dispose()
elif __name__ == "__main__":
    result = unittest.TextTestRunner().run(
        unittest.defaultTestLoader.loadTestsFromModule(sys.modules[__name__])
    )
    folder = ROOT / "tmp/qa-vex014d-evidence" / f"backend-{int(time.time()*1000)}"
    folder.mkdir(parents=True)
    report = {
        "passed": result.testsRun - len(result.failures) - len(result.errors),
        "tests": result.testsRun,
        "failures": len(result.failures),
        "errors": len(result.errors),
        "scope": "ACTUAL_SOURCE_SQLITE_ORM_SERVICES; IDENTITY_STAND_INS; PG_REGEX_CONSTRAINT_ADAPTER; NOT_POSTGRESQL_OR_REAL_AUTH",
    }
    (folder / "report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps({"folder": str(folder), **report}))
    sys.exit(0 if result.wasSuccessful() else 1)
