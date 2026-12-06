"""Actual snapshot ORM/service/audit tests. Synthetic SQLite ONLY, not PostgreSQL/auth."""

from __future__ import annotations

import argparse
import copy
import hashlib
import importlib.util
import io
import json
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any

from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from fastapi import HTTPException
from sqlalchemy import DateTime, create_engine, delete, select
from sqlalchemy.orm import Session

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "vex014b_fixture", ROOT / "qa/vex014b_backend_check.py"
)
assert spec and spec.loader
B = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = B
spec.loader.exec_module(B)
# Reuse the REAL audit service with only ambient identity clock/correlation replaced.
for name in ["vayujit_api.audit", "vayujit_api.identity"]:
    module = ModuleType(name)
    module.__path__ = [str(ROOT / "apps/api" / name.replace(".", "/"))]
    sys.modules[name] = module
for name, field, fn in [
    ("vayujit_api.identity.service", "now", B.service.now),
    ("vayujit_api.core.observability", "correlation_id", lambda: "synthetic-vex014c"),
]:
    module = ModuleType(name)
    setattr(module, field, fn)
    sys.modules[name] = module
audit = B.load("vayujit_api.audit.models", "apps/api/vayujit_api/audit/models.py")
Cmodels = B.load(
    "vayujit_api.intelligence.sourcing_comparison_models",
    "apps/api/vayujit_api/intelligence/sourcing_comparison_models.py",
)
C = B.load(
    "vayujit_api.intelligence.sourcing_comparison_service",
    "apps/api/vayujit_api/intelligence/sourcing_comparison_service.py",
)
for table in [audit.AuditEvent.__table__, Cmodels.SourcingQuoteComparisonSnapshot.__table__]:
    for column in table.columns:
        if isinstance(column.type, DateTime):
            column.type = B.AwareDate()


class Store(B.Store):
    def __init__(self, *, engine: Any = None) -> None:
        super().__init__(engine=engine)
        audit.AuditEvent.__table__.create(self.engine)
        Cmodels.SourcingQuoteComparisonSnapshot.__table__.create(self.engine)

    def save_comparison(
        self, body: dict[str, Any] | None = None, owner: Any = None
    ) -> dict[str, Any]:
        body = body or self.body()
        with Session(self.engine) as db:
            return C.save_comparison(
                db, owner or self.owner, B.RFQ, B.schemas.QuoteComparisonSave.model_validate(body)
            )

    def body(self, key: str = "synthetic-comparison", **change: Any) -> dict[str, Any]:
        return {
            "product_id": str(B.PRODUCT),
            "expected_rfq_version": 1,
            "expected_evaluation_fingerprint": self.compare()["evaluation_fingerprint"],
            "idempotency_key": key,
            **change,
        }

    def read(self, id: str, owner: Any = None) -> dict[str, Any]:
        with Session(self.engine) as db:
            return C.saved_comparison(db, owner or self.owner, uuid.UUID(id))

    def pair(self) -> None:
        self.save(B.request())
        self.save(B.request(1))


class Behavior(unittest.TestCase):
    def setUp(self) -> None:
        self.store = Store()

    def tearDown(self) -> None:
        self.store.engine.dispose()

    def test_payload_contains_owner_product_quantity_sources_calculation_ties_and_time(
        self,
    ) -> None:
        self.store.pair()
        saved = self.store.save_comparison()
        p = saved["payload"]
        r = p["projection"]["recorded_price_comparison"]
        self.assertEqual(p["owner_id"], str(B.OWNER))
        self.assertEqual(p["product_id"], str(B.PRODUCT))
        self.assertEqual(r["requested_quantity"], "100")
        self.assertEqual(r["requested_unit"], "PIECE")
        self.assertEqual([v["rank"] for v in r["ranking"]], [1, 1])
        self.assertEqual(r["version"], "recorded-unit-price-identity-v1")
        self.assertEqual(saved["evaluated_at"], p["projection"]["evaluated_at"])
        self.assertEqual(
            p["projection"]["rows"][0]["original"]["evidence_refs"], ["synthetic:unverified"]
        )
        self.assertEqual(saved["freshness"]["status"], "CURRENT")
        with Session(self.store.engine) as db:
            events = list(db.scalars(select(audit.AuditEvent)))
            self.assertEqual(len(events), 1)
            self.assertEqual(str(events[0].entity_id), saved["id"])

    def test_empty_and_legacy_blocked_results_are_real_history(self) -> None:
        empty = self.store.save_comparison()
        self.assertEqual(empty["payload"]["projection"]["status"], "NO_QUOTES")
        self.store.save(B.request(commercial_terms=None, expected_previous_version=None))
        legacy = self.store.save_comparison(self.store.body("synthetic-legacy"))
        self.assertFalse(
            legacy["payload"]["projection"]["recorded_price_comparison"]["ranking_eligible"]
        )
        self.assertEqual(self.store.read(empty["id"])["payload"], empty["payload"])
        self.assertEqual(self.store.read(empty["id"])["freshness"]["status"], "STALE")

    def test_quote_change_cannot_rewrite_history_and_explicit_recompute_keeps_parent(self) -> None:
        self.store.pair()
        old = self.store.save_comparison()
        frozen = copy.deepcopy(old["payload"])
        self.store.save(
            B.request(
                expected_previous_version=1,
                idempotency_key="synthetic-new",
                commercial_terms=B.terms(pricing="FLAT", price_tiers=[]),
                unit_price="9.0000",
            )
        )
        read = self.store.read(old["id"])
        self.assertEqual(read["payload"], frozen)
        self.assertEqual(read["freshness"]["status"], "STALE")
        new = self.store.save_comparison(
            self.store.body("synthetic-recompute", recompute_of=old["id"])
        )
        self.assertEqual(new["version"], 2)
        self.assertEqual(new["recompute_of"], old["id"])
        self.assertEqual(self.store.read(old["id"])["payload"], frozen)

    def test_exact_key_replay_after_dependency_change_is_same_snapshot_and_one_audit(self) -> None:
        self.store.pair()
        body = self.store.body()
        old = self.store.save_comparison(body)
        self.store.save(
            B.request(expected_previous_version=1, idempotency_key="synthetic-revision")
        )
        replay = self.store.save_comparison(body)
        self.assertEqual(replay["id"], old["id"])
        self.assertEqual(replay["payload"], old["payload"])
        with Session(self.store.engine) as db:
            self.assertEqual(len(list(db.scalars(select(audit.AuditEvent)))), 1)

    def test_changed_preview_or_key_and_wrong_product_are_conflicts(self) -> None:
        self.store.pair()
        body = self.store.body()
        self.store.save_comparison(body)
        for change in [
            {"expected_evaluation_fingerprint": "0" * 64},
            {"product_id": str(uuid.uuid4())},
            {"expected_rfq_version": 2},
        ]:
            with self.subTest(change=change), self.assertRaises(HTTPException) as exc:
                self.store.save_comparison({**body, **change})
            self.assertEqual(exc.exception.status_code, 409)
        stale = self.store.body("synthetic-stale")
        self.store.save(B.request(expected_previous_version=1, idempotency_key="synthetic-changed"))
        with self.assertRaises(HTTPException) as exc:
            self.store.save_comparison(stale)
        self.assertEqual(exc.exception.status_code, 409)

    def test_deleted_quote_dependency_does_not_cascade_snapshot(self) -> None:
        self.store.pair()
        old = self.store.save_comparison()
        with Session(self.store.engine) as db:
            db.execute(delete(B.models.SupplierQuote))
            db.commit()
        read = self.store.read(old["id"])
        self.assertEqual(read["payload"], old["payload"])
        self.assertEqual(read["freshness"]["status"], "STALE")

    def test_quote_version_evidence_is_retained_and_missing_or_changed_source_is_stale(
        self,
    ) -> None:
        self.store.pair()
        old = self.store.save_comparison()
        self.assertEqual(len(old["payload"]["quote_version_snapshots"]), 2)
        with Session(self.store.engine) as db:
            row = db.scalar(select(B.models.SupplierQuoteVersion))
            row.snapshot = {**row.snapshot, "evidence_refs": ["synthetic:changed"]}
            db.commit()
        self.assertEqual(self.store.read(old["id"])["freshness"]["status"], "STALE")
        with Session(self.store.engine) as db:
            db.execute(delete(B.models.SupplierQuoteVersion))
            db.commit()
        read = self.store.read(old["id"])
        self.assertEqual(read["freshness"]["status"], "STALE")
        self.assertEqual(read["payload"], old["payload"])

    def test_deleted_product_and_rfq_keep_owner_readable_history(self) -> None:
        self.store.pair()
        old = self.store.save_comparison()
        with Session(self.store.engine) as db:
            db.execute(delete(B.ProductIdentity))
            db.execute(delete(B.models.RequestForQuote))
            db.commit()
        self.assertEqual(self.store.read(old["id"])["payload"], old["payload"])
        self.assertEqual(self.store.read(old["id"])["freshness"]["status"], "STALE")
        with Session(self.store.engine) as db:
            self.assertEqual(len(C.list_saved_comparisons(db, self.store.owner, B.RFQ)), 1)

    def test_ORM_update_and_delete_are_rejected(self) -> None:
        old = self.store.save_comparison()
        for op in ["update", "delete"]:
            with Session(self.store.engine) as db:
                row = db.get(Cmodels.SourcingQuoteComparisonSnapshot, uuid.UUID(old["id"]))
                if op == "update":
                    row.payload = {}
                else:
                    db.delete(row)
                with self.assertRaises(ValueError):
                    db.flush()
                db.rollback()
        self.assertEqual(self.store.read(old["id"])["payload"], old["payload"])

    def test_integrity_corruption_is_not_rendered_as_saved_success(self) -> None:
        old = self.store.save_comparison()
        with self.store.engine.begin() as c:
            c.execute(Cmodels.SourcingQuoteComparisonSnapshot.__table__.update().values(payload={}))
        with self.assertRaises(HTTPException) as exc:
            self.store.read(old["id"])
        self.assertEqual(exc.exception.status_code, 409)
        # PostgreSQL additionally blocks this bulk UPDATE via the migration trigger;
        # no claim that SQLite executed that PostgreSQL trigger.

    def test_owner_isolation_and_recompute_scope_are_default_deny(self) -> None:
        old = self.store.save_comparison()
        with self.assertRaises(HTTPException) as exc:
            self.store.read(old["id"], SimpleNamespace(id=B.OTHER))
        self.assertEqual(exc.exception.status_code, 404)
        with Session(self.store.engine) as db:
            self.assertEqual(C.list_saved_comparisons(db, SimpleNamespace(id=B.OTHER), B.RFQ), [])

    def test_time_expiry_changes_only_freshness(self) -> None:
        self.store.pair()
        old = self.store.save_comparison()
        original = B.service.now
        try:
            B.service.now = lambda: B.AT + timedelta(days=3)
            read = self.store.read(old["id"])
            self.assertEqual(read["payload"], old["payload"])
            self.assertEqual(read["freshness"]["status"], "STALE")
        finally:
            B.service.now = original

    def test_tier_boundary_and_incompatible_history_never_invent_conversion(self) -> None:
        self.store.pair()
        for qty in [99, 100, 499, 500, 501]:
            self.store.quantity(qty)
            snap = self.store.save_comparison(self.store.body(f"synthetic-tier-{qty}"))
            r = snap["payload"]["projection"]["recorded_price_comparison"]
            self.assertEqual(r["ranking_eligible"], qty >= 100)
            if qty >= 100:
                self.assertEqual(
                    r["rows"][0]["normalized"]["unit_price"], "10.1001" if qty < 500 else "8.0000"
                )
        self.store.save(
            B.request(
                1, currency="USD", expected_previous_version=1, idempotency_key="synthetic-fx"
            )
        )
        snap = self.store.save_comparison(self.store.body("synthetic-fx-comparison"))
        self.assertFalse(
            snap["payload"]["projection"]["recorded_price_comparison"]["ranking_eligible"]
        )

    def test_changed_rfq_version_and_membership_do_not_silently_recapture(self) -> None:
        self.store.pair()
        old = self.store.save_comparison()
        body = self.store.body("synthetic-revision")
        with Session(self.store.engine) as db:
            row = db.get(B.models.RequestForQuote, B.RFQ)
            row.version = 2
            db.commit()
        self.assertEqual(self.store.read(old["id"])["freshness"]["status"], "STALE")
        with self.assertRaises(HTTPException):
            self.store.save_comparison(body)
        with Session(self.store.engine) as db:
            db.execute(delete(B.models.RFQSupplier))
            db.commit()
        self.assertEqual(self.store.read(old["id"])["payload"], old["payload"])
        with self.assertRaises(HTTPException):
            self.store.save_comparison(self.store.body("synthetic-member", expected_rfq_version=2))


class FileBehavior(unittest.TestCase):
    def setUp(self) -> None:
        parent = ROOT / "tmp/qa-vex014c-evidence"
        parent.mkdir(parents=True, exist_ok=True)
        self.temp = tempfile.TemporaryDirectory(prefix="sqlite-synthetic-", dir=parent)
        self.file = Path(self.temp.name) / "fixture.sqlite"
        self.engine = create_engine(
            "sqlite+pysqlite:///" + self.file.as_posix(),
            connect_args={"check_same_thread": False, "timeout": 15},
        )
        self.store = Store(engine=self.engine)
        self.store.pair()
        (self.file.parent / "marker.json").write_text(
            json.dumps({"purpose": "VEX014C_SQLITE_SYNTHETIC", "file": str(self.file.resolve())}),
            encoding="utf8",
        )

    def tearDown(self) -> None:
        self.engine.dispose()
        self.temp.cleanup()

    def test_fresh_process_readonly_reconstructs_exact_saved_body(self) -> None:
        old = self.store.save_comparison()
        result = subprocess.run(
            [
                sys.executable,
                "-I",
                str(Path(__file__).resolve()),
                "--read-file",
                str(self.file),
                "--snapshot",
                old["id"],
            ],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr[-1000:])
        read = json.loads(result.stdout)
        self.assertEqual(read["snapshot_id"], old["id"])
        self.assertEqual(read["payload_digest"], old["payload"]["snapshot_integrity"])

    def test_concurrent_same_key_retains_one_snapshot_and_audit(self) -> None:
        body = self.store.body()
        barrier = threading.Barrier(2)

        def worker() -> str:
            barrier.wait(timeout=10)
            return self.store.save_comparison(body)["id"]

        with ThreadPoolExecutor(max_workers=2) as pool:
            ids = list(pool.map(lambda _: worker(), range(2)))
        self.assertEqual(ids[0], ids[1])
        with Session(self.engine) as db:
            self.assertEqual(
                len(list(db.scalars(select(Cmodels.SourcingQuoteComparisonSnapshot)))), 1
            )
            self.assertEqual(len(list(db.scalars(select(audit.AuditEvent)))), 1)

    def test_concurrent_quote_update_and_snapshot_is_old_stale_or_rejected(self) -> None:
        body = self.store.body("synthetic-race")
        barrier = threading.Barrier(2)

        def worker(kind: str) -> str:
            barrier.wait(timeout=10)
            if kind == "quote":
                self.store.save(
                    B.request(expected_previous_version=1, idempotency_key="synthetic-race-quote")
                )
                return "UPDATED"
            try:
                return self.store.save_comparison(body)["id"]
            except HTTPException as exc:
                self.assertEqual(exc.status_code, 409)
                return "CONFLICT"

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(worker, ["quote", "snapshot"]))
        self.assertEqual(results[0], "UPDATED")
        if results[1] != "CONFLICT":
            read = self.store.read(results[1])
            self.assertEqual(read["freshness"]["status"], "STALE")
            self.assertEqual(len(read["payload"]["projection"]["rows"]), 2)


class MigrationChecks(unittest.TestCase):
    def test_single_head_and_new_migration_compiles_postgresql_DDL_offline(self) -> None:
        config = Config()
        config.set_main_option("script_location", str(ROOT / "apps/api/alembic"))
        self.assertEqual(ScriptDirectory.from_config(config).get_heads(), ["20261208_0151"])
        module = B.load(
            "vex014c_migration",
            "apps/api/alembic/versions/20261208_0151_sourcing_quote_comparisons.py",
        )
        out = io.StringIO()
        ctx = MigrationContext.configure(
            dialect_name="postgresql", opts={"as_sql": True, "output_buffer": out}
        )
        module.op = Operations(ctx)
        module.upgrade()
        sql = out.getvalue()
        for part in [
            "CREATE TABLE intelligence_sourcing_quote_comparisons",
            "uq_sourcing_comparison_key",
            "uq_sourcing_comparison_version",
            "BEFORE UPDATE OR DELETE",
            "reject_sourcing_comparison_mutation",
        ]:
            self.assertIn(part, sql)
        self.assertNotIn("REFERENCES intelligence_rfqs", sql)

    def test_downgrade_refuses_populated_history_before_any_drop(self) -> None:
        module = B.load(
            "vex014c_migration_downgrade",
            "apps/api/alembic/versions/20261208_0151_sourcing_quote_comparisons.py",
        )
        drops = []
        module.op = SimpleNamespace(
            execute=lambda sql: None,
            get_bind=lambda: SimpleNamespace(execute=lambda q: SimpleNamespace(first=lambda: (1,))),
            drop_table=lambda n: drops.append(n),
        )
        with self.assertRaisesRegex(RuntimeError, "HISTORY_DOWNGRADE_REFUSED"):
            module.downgrade()
        self.assertEqual(drops, [])


def app_for(store: Store) -> Any:
    app = B.app_for(store)

    @app.post("/api/v1/intelligence/sourcing/rfqs/{rfq_id}/comparisons", status_code=201)
    def save(rfq_id: uuid.UUID, data: B.schemas.QuoteComparisonSave) -> Any:
        with Session(store.engine) as db:
            return C.save_comparison(db, store.owner, rfq_id, data)

    @app.get("/api/v1/intelligence/sourcing/rfqs/{rfq_id}/comparisons")
    def history(rfq_id: uuid.UUID) -> Any:
        with Session(store.engine) as db:
            return {"items": C.list_saved_comparisons(db, store.owner, rfq_id)}

    @app.get("/api/v1/intelligence/sourcing/comparison-snapshots/{id}")
    def read(id: uuid.UUID) -> Any:
        return store.read(str(id))

    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--read-file")
    parser.add_argument("--snapshot")
    parser.add_argument("--serve", type=int)
    options = parser.parse_args()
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
    elif options.read_file:
        file = Path(options.read_file).resolve()
        parent = (ROOT / "tmp/qa-vex014c-evidence").resolve()
        assert file.is_relative_to(parent) and file.name == "fixture.sqlite" and file.is_file()
        marker = json.loads((file.parent / "marker.json").read_text())
        assert marker == {"purpose": "VEX014C_SQLITE_SYNTHETIC", "file": str(file)}
        engine = create_engine(
            "sqlite+pysqlite://",
            creator=lambda: sqlite3.connect(file.as_uri() + "?mode=ro", uri=True),
        )
        try:
            with Session(engine) as db:
                row = C.saved_comparison(
                    db, SimpleNamespace(id=B.OWNER), uuid.UUID(options.snapshot)
                )
            print(
                json.dumps(
                    {
                        "snapshot_id": row["id"],
                        "payload_digest": row["payload"]["snapshot_integrity"],
                        "mode": "SQLITE_READ_ONLY_NOT_POSTGRESQL",
                    }
                )
            )
        finally:
            engine.dispose()
    else:
        result = unittest.TextTestRunner().run(
            unittest.defaultTestLoader.loadTestsFromModule(sys.modules[__name__])
        )
        out = ROOT / "tmp/qa-vex014c-evidence" / f"backend-{int(time.time()*1000)}"
        out.mkdir(parents=True, exist_ok=True)
        report = {
            "tests": result.testsRun,
            "failures": len(result.failures),
            "errors": len(result.errors),
            "scope": "ACTUAL_SOURCE_ORM_AUDIT_SQLITE_MEMORY_AND_OWNED_FILE; "
            "READONLY_FRESH_PROCESS; NOT_POSTGRESQL_OR_REAL_AUTH",
            "source_sha256": {},
        }
        for file in [
            "sourcing_comparison_models.py",
            "sourcing_comparison_service.py",
            "sourcing_service.py",
            "sourcing_schemas.py",
            "recorded_quote_normalization.py",
        ]:
            rel = "apps/api/vayujit_api/intelligence/" + file
            report["source_sha256"][rel] = hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()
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
