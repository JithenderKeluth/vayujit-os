"""Non-database source-contract tests. No application/config imports or engine creation."""

from __future__ import annotations

import ast
import copy
import hashlib
import importlib.abc
import importlib.util
import json
import sys
import time
import unittest
import uuid
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Annotated, Any, cast

import pytest
from fastapi import APIRouter, Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]


class NoApplicationImports(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname: str, path: Any = None, target: Any = None) -> Any:
        if fullname in {
            "vayujit_api.main",
            "vayujit_api.core.database",
            "vayujit_api.core.config",
        }:
            raise AssertionError("APPLICATION_CONFIG_OR_DATABASE_IMPORT_DENIED")
        return None


sys.meta_path.insert(0, NoApplicationImports())
# The real intelligence package initializer aggregates ORM mappings. Load only
# the actual pure module file, not that initializer or any application settings.
for name in ["vayujit_api", "vayujit_api.intelligence"]:
    package = ModuleType(name)
    package.__path__ = [str(ROOT / "apps/api" / name.replace(".", "/"))]
    sys.modules[name] = package
module_name = "vayujit_api.intelligence.legacy_quote_comparability"
spec = importlib.util.spec_from_file_location(
    module_name,
    ROOT / "apps/api/vayujit_api/intelligence/legacy_quote_comparability.py",
)
assert spec is not None and spec.loader is not None
projection = importlib.util.module_from_spec(spec)
sys.modules[module_name] = projection
spec.loader.exec_module(projection)
project_legacy_quotes = projection.project_legacy_quotes

AT = datetime(2026, 11, 19, tzinfo=UTC)
OWNER, OTHER, RFQ, REQ = [uuid.UUID(int=n) for n in range(1, 5)]


def quote(n: int = 1, **changes: Any) -> dict[str, Any]:
    row = dict(
        id=uuid.UUID(int=10 + n),
        owner_id=OWNER,
        rfq_id=RFQ,
        supplier_id=uuid.UUID(int=20 + n),
        version=1,
        quote_reference=f"SYNTHETIC-{n}",
        currency="INR",
        unit_price=Decimal("10.1001"),
        moq=100,
        quote_date=AT - timedelta(days=1),
        valid_until=AT + timedelta(days=1),
        payload={},
        evidence_refs=["synthetic:manual-unverified"],
        status="received",
    )
    return {**row, **changes}


def project(rows: list[dict[str, Any]] | None = None, quantity: object = 100) -> dict[str, Any]:
    return project_legacy_quotes(
        rfq_id=str(RFQ),
        requirement_version=1,
        requirement_payload={"target_quantity": quantity},
        quotes=rows if rows is not None else [quote(), quote(2)],
        evaluated_at=AT,
    )


def dimension(result: dict[str, Any], key: str, index: int = 0) -> dict[str, str]:
    return next(d for d in result["rows"][index]["dimensions"] if d["key"] == key)


def source_functions(relative: str, names: set[str], namespace: dict[str, Any]) -> dict[str, Any]:
    source = (ROOT / relative).read_text(encoding="utf-8")
    body = [ast.ImportFrom(module="__future__", names=[ast.alias(name="annotations")], level=0)]
    body += [
        n for n in ast.parse(source).body if isinstance(n, ast.FunctionDef) and n.name in names
    ]
    exec(
        compile(
            ast.fix_missing_locations(ast.Module(body=body, type_ignores=[])),
            relative,
            "exec",
        ),
        namespace,
    )
    return namespace


class Field:
    def __init__(self, name: str):
        self.name = name

    def __eq__(self, value: object) -> tuple[str, object]:
        return self.name, value  # type: ignore[override]

    def in_(self, values: list[object]) -> tuple[str, str, list[object]]:
        return "IN", self.name, values


def model(name: str) -> type:
    return type(
        name,
        (),
        {
            k: Field(k)
            for k in [
                "id",
                "owner_id",
                "rfq_id",
                "supplier_id",
                "version",
                "requirement_id",
                "quote_id",
                "kind",
            ]
        },
    )


RFQModel, SnapshotModel, QuoteModel = [
    model(n) for n in ["RequestForQuote", "SourcingRequirementVersion", "SupplierQuote"]
]
LineModel = model("SupplierQuoteLine")


class Query:
    def __init__(self, selected: type):
        self.selected, self.conditions, self.order = selected, [], []

    def where(self, *conditions: tuple[str, object]) -> Query:
        self.conditions.extend(conditions)
        return self

    def order_by(self, *fields: Field) -> Query:
        self.order.extend(fields)
        return self


class ReadOnlySession:
    def __init__(self, rows: list[dict[str, Any]] | None = None):
        self.data = {
            RFQModel: [dict(id=RFQ, owner_id=OWNER, requirement_id=REQ, requirement_version=1)],
            SnapshotModel: [
                dict(
                    owner_id=OWNER,
                    requirement_id=REQ,
                    version=1,
                    payload={"target_quantity": 100},
                ),
                dict(
                    owner_id=OWNER,
                    requirement_id=REQ,
                    version=2,
                    payload={"target_quantity": 999},
                ),
            ],
            QuoteModel: rows if rows is not None else [quote(2), quote()],
            LineModel: [
                dict(
                    id=uuid.UUID(int=555),
                    owner_id=OWNER,
                    quote_id=uuid.UUID(int=11),
                    kind="freight",
                    amount=Decimal("12.3456"),
                    currency="INR",
                )
            ],
        }
        self.queries: list[Query] = []

    def scalars(self, q: Query) -> list[SimpleNamespace]:
        self.queries.append(q)
        rows = [
            r
            for r in self.data[q.selected]
            if all(
                (r.get(c[1]) in c[2]) if len(c) == 3 else r.get(c[0]) == c[1] for c in q.conditions
            )
        ]
        if q.order:
            rows = sorted(rows, key=lambda row: tuple(row.get(f.name) for f in q.order))
        return [SimpleNamespace(**r) for r in rows]

    def scalar(self, q: Query) -> SimpleNamespace | None:
        rows = self.scalars(q)
        return rows[0] if rows else None

    def commit(self) -> None:
        raise AssertionError("READ_ONLY_NO_COMMIT")

    def add(self, value: object) -> None:
        raise AssertionError("READ_ONLY_NO_ADD")


service = source_functions(
    "apps/api/vayujit_api/intelligence/sourcing_service.py",
    {"get_owned", "compare_quotes"},
    dict(
        select=Query,
        SupplierQuote=QuoteModel,
        SupplierQuoteLine=LineModel,
        RequestForQuote=RFQModel,
        SourcingRequirementVersion=SnapshotModel,
        HTTPException=HTTPException,
        dump=vars,
        now=lambda: AT,
    ),
)


def api(db: ReadOnlySession) -> TestClient:
    """Actual route/auth functions with synthetic resolver/session dependencies, no real session."""

    def session() -> ReadOnlySession:
        return db

    auth = source_functions(
        "apps/api/vayujit_api/identity/router.py",
        {"current_user"},
        dict(
            DatabaseSession=Annotated[Any, Depends(session)],
            SessionCookie=Annotated[str | None, Cookie(alias="vayujit_session")],
            resolve=lambda _db, token: (
                SimpleNamespace(id=OWNER if token == "owner" else OTHER)
                if token in {"owner", "other"}
                else None
            ),
            HTTPException=HTTPException,
        ),
    )
    router = APIRouter(prefix="/api/v1/intelligence/sourcing")
    source_functions(
        "apps/api/vayujit_api/intelligence/sourcing_router.py",
        {"quote_compare", "quote_compare_alias"},
        dict(
            router=router,
            uuid=uuid,
            DB=Annotated[Any, Depends(session)],
            Owner=Annotated[Any, Depends(auth["current_user"])],
            compare_quotes=service["compare_quotes"],
        ),
    )
    app = FastAPI()
    app.include_router(router)
    client = TestClient(app)
    client.cookies.set("vayujit_session", "owner")
    return client


canonical_source = (
    ROOT / "apps/api/vayujit_api/intelligence/supplier_comparison_service.py"
).read_text(encoding="utf-8")
metrics = next(
    n
    for n in ast.parse(canonical_source).body
    if isinstance(n, ast.Assign)
    and any(isinstance(t, ast.Name) and t.id == "COMPARISON_METRICS" for t in n.targets)
)
canonical = source_functions(
    "apps/api/vayujit_api/intelligence/supplier_comparison_service.py",
    {
        "_json",
        "_fingerprint",
        "_product_signature",
        "_product_comparability",
        "_metric_comparisons",
    },
    dict(
        Decimal=Decimal,
        InvalidOperation=InvalidOperation,
        json=json,
        hashlib=hashlib,
        uuid=uuid,
        datetime=datetime,
        Mapping=Mapping,
        Any=Any,
        cast=cast,
        COMPARISON_METRICS=ast.literal_eval(metrics.value),
    ),
)


def cost_rows() -> list[dict[str, Any]]:
    return [
        dict(
            canonical_supplier_id=str(n),
            supplier=f"Synthetic-{n}",
            provenance=["synthetic:canonical-snapshot"],
            metrics={
                name: dict(
                    value=Decimal("10.1001"),
                    currency="INR",
                    unit="per_unit",
                    state="KNOWN",
                )
                for name in canonical["COMPARISON_METRICS"]
            },
            scenario_scope={"freight_scope": [], "tax_scope": [], "duty_scope": []},
            calculation_versions={"landed_cost": "existing-canonical-version"},
        )
        for n in [1, 2]
    ]


class IntegrityTests(unittest.TestCase):
    def test_old_equal_currency_does_not_rank(self) -> None:
        result = project()
        self.assertFalse(result["comparable"])
        self.assertEqual(result["ranking"], [])
        self.assertIsNone(result["best_quote_id"])

    def test_empty_and_single_are_not_comparable(self) -> None:
        self.assertEqual(project([])["status"], "NO_QUOTES")
        self.assertEqual(project([quote()])["status"], "INSUFFICIENT_QUOTES")

    def test_distinct_currency_is_specific(self) -> None:
        r = project([quote(), quote(2, currency="USD")])
        self.assertEqual(r["status"], "NOT_DIRECTLY_COMPARABLE")
        self.assertEqual(dimension(r, "currency_fx")["state"], "CONFLICT")

    def test_precision_zero_and_original_payload_are_retained_without_conversion(
        self,
    ) -> None:
        rows = [
            quote(unit_price=Decimal("12345678901234.5678"), payload={"pack_size": 12}),
            quote(2, unit_price=Decimal("0.0000")),
        ]
        before = copy.deepcopy(rows)
        r = project(rows)
        self.assertEqual(r["rows"][0]["original"]["unit_price"], "12345678901234.5678")
        self.assertEqual(r["rows"][1]["original"]["unit_price"], "0.0000")
        self.assertEqual(rows, before)
        self.assertIsNone(r["rows"][0]["normalized"]["unit_price"])
        self.assertEqual(r["rows"][0]["source_record"]["payload"], {"pack_size": 12})

    def test_expired_latest_does_not_fall_back_to_older_price(self) -> None:
        r = project(
            [
                quote(),
                quote(
                    id=uuid.UUID(int=99),
                    version=2,
                    valid_until=AT - timedelta(seconds=1),
                ),
                quote(2),
            ]
        )
        self.assertEqual(r["rows"][0]["eligibility"], "SUPERSEDED")
        self.assertEqual(r["rows"][1]["eligibility"], "EXPIRED")
        self.assertEqual(len(r["rows"]), 3)

    def test_missing_timezone_or_expiry_is_unknown(self) -> None:
        for expiry in [None, "invalid", datetime(2027, 1, 1)]:
            self.assertEqual(
                dimension(project([quote(valid_until=expiry)]), "validity")["state"],
                "UNKNOWN",
            )

    def test_expiry_boundary_reuses_existing_legacy_less_than_rule(self) -> None:
        self.assertEqual(
            dimension(project([quote(valid_until=AT)]), "validity")["state"], "CURRENT"
        )
        self.assertEqual(
            dimension(project([quote(valid_until=AT - timedelta(microseconds=1))]), "validity")[
                "state"
            ],
            "EXPIRED",
        )

    def test_conflicting_dates_are_not_current(self) -> None:
        self.assertEqual(
            dimension(project([quote(quote_date=AT + timedelta(days=2))]), "validity")["state"],
            "INVALID",
        )

    def test_generic_tier_unit_fx_freight_lead_claims_are_not_promoted(self) -> None:
        r = project(
            [
                quote(
                    payload={
                        "quantity_tiers": [{"min": 1, "max": 100, "price": "1"}],
                        "unit": "each",
                        "pack_size": 1,
                        "fx_rate": 1,
                        "fx_source": "synthetic",
                        "fx_date": "2026-11-19",
                        "freight_included": True,
                        "lead_time": 2,
                    }
                )
            ]
        )
        for key in ["price_tier", "unit_pack", "freight_delivery", "lead_time"]:
            self.assertEqual(dimension(r, key)["state"], "UNKNOWN")
        self.assertEqual(r["rows"][0]["normalized"]["status"], "NOT_PERFORMED")

    def test_latest_version_changes_fingerprint_no_cached_winner(self) -> None:
        self.assertNotEqual(
            project()["input_fingerprint"],
            project([quote(version=2), quote(2)])["input_fingerprint"],
        )

    def test_fingerprint_stable_across_evaluation_time_only(self) -> None:
        r = project()
        later = project_legacy_quotes(
            rfq_id=str(RFQ),
            requirement_version=1,
            requirement_payload={"target_quantity": 100},
            quotes=[quote(), quote(2)],
            evaluated_at=AT + timedelta(seconds=1),
        )
        self.assertEqual(r["input_fingerprint"], later["input_fingerprint"])

    def test_duplicate_latest_version_remains_conflict(self) -> None:
        r = project([quote(), quote(id=uuid.UUID(int=99))])
        self.assertEqual(dimension(r, "version")["state"], "CONFLICT")

    def test_missing_or_invalid_version_never_becomes_current(self) -> None:
        for value in [None, 0, True]:
            self.assertEqual(
                dimension(project([quote(version=value)]), "version")["state"], "UNKNOWN"
            )

    def test_api_exact_owned_rfq_pinned_snapshot_and_alias(self) -> None:
        db = ReadOnlySession()
        client = api(db)
        for path in [f"rfqs/{RFQ}/compare", f"quotes/compare/{RFQ}"]:
            response = client.get("/api/v1/intelligence/sourcing/" + path)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["requested_quantity"]["value"], "100")
            self.assertEqual(response.json()["rfq_id"], str(RFQ))
        self.assertTrue(all(("owner_id", OWNER) in q.conditions for q in db.queries))

    def test_api_owner_missing_cookie_missing_rfq_default_deny(self) -> None:
        client = api(ReadOnlySession())
        client.cookies.clear()
        self.assertEqual(
            client.get(f"/api/v1/intelligence/sourcing/rfqs/{RFQ}/compare").status_code,
            401,
        )
        client.cookies.set("vayujit_session", "other")
        self.assertEqual(
            client.get(f"/api/v1/intelligence/sourcing/rfqs/{RFQ}/compare").status_code,
            404,
        )
        client.cookies.set("vayujit_session", "owner")
        self.assertEqual(
            client.get(
                f"/api/v1/intelligence/sourcing/rfqs/{uuid.UUID(int=999)}/compare"
            ).status_code,
            404,
        )

    def test_missing_snapshot_never_uses_current_requirement(self) -> None:
        db = ReadOnlySession()
        db.data[SnapshotModel] = db.data[SnapshotModel][1:]
        r = api(db).get(f"/api/v1/intelligence/sourcing/rfqs/{RFQ}/compare")
        self.assertIsNone(r.json()["requested_quantity"]["value"])

    def test_service_deterministic_order_and_owner_filtered_quotes(self) -> None:
        db = ReadOnlySession([quote(2), quote(), quote(3, owner_id=OTHER)])
        r = service["compare_quotes"](db, SimpleNamespace(id=OWNER), RFQ)
        self.assertEqual([x["quote_reference"] for x in r["rows"]], ["SYNTHETIC-1", "SYNTHETIC-2"])
        self.assertEqual(r["rows"][0]["original"]["recorded_lines"][0]["amount"], "12.3456")

    def test_canonical_comparable_cost_metric_decimal_delta(self) -> None:
        rows = cost_rows()
        rows[1]["metrics"]["supplier_unit_price"]["value"] = Decimal("10.1002")
        result = canonical["_metric_comparisons"](rows, "COMPARABLE")
        m = next(x for x in result if x["metric"] == "supplier_unit_price")
        self.assertEqual(m["state"], "AVAILABLE")
        self.assertEqual(m["delta"], "0.0001")

    def test_canonical_missing_and_incompatible_cost_basis(self) -> None:
        for value, expected in [
            (None, "UNKNOWN"),
            (Decimal("10"), "NOT_DIRECTLY_COMPARABLE"),
        ]:
            rows = cost_rows()
            rows[1]["metrics"]["supplier_unit_price"]["value"] = value
            rows[1]["metrics"]["supplier_unit_price"]["currency"] = "USD"
            m = next(
                x
                for x in canonical["_metric_comparisons"](rows, "COMPARABLE")
                if x["metric"] == "supplier_unit_price"
            )
            self.assertEqual(m["state"], expected)
            self.assertIsNone(m["delta"])

    def test_canonical_pack_identity_match_and_conflict(self) -> None:
        a = SimpleNamespace(
            title="Synthetic product",
            category="Home",
            moq_unit="each",
            specifications={"pack_quantity": 1, "unit_of_measure": "each"},
        )
        b = copy.deepcopy(a)
        self.assertEqual(canonical["_product_comparability"]([a, b])[0], "COMPARABLE")
        b.specifications["pack_quantity"] = 12
        self.assertEqual(canonical["_product_comparability"]([a, b])[0], "NOT_COMPARABLE")


for value in [None, 0, -1, True, "NaN", "Infinity", "not-a-number"]:

    def invalid_quantity(self: IntegrityTests, value: object = value) -> None:
        self.assertIsNone(project(quantity=value)["requested_quantity"]["value"])

    setattr(
        IntegrityTests,
        f'test_invalid_quantity_{str(value).replace("-","minus")}',
        invalid_quantity,
    )
for value in [1, 99, 100, 101, 499, 500, 501]:

    def tier_boundary(self: IntegrityTests, value: int = value) -> None:
        r = project(
            [quote(payload={"quantity_tiers": [{"min": 100, "max": 500, "price": "1"}]})],
            quantity=value,
        )
        self.assertEqual(dimension(r, "price_tier")["state"], "UNKNOWN")
        self.assertEqual(dimension(r, "moq")["state"], "UNKNOWN")
        self.assertFalse(r["ranking_eligible"])

    setattr(IntegrityTests, f"test_unsupported_tier_boundary_{value}", tier_boundary)


if __name__ == "__main__":
    closure_spec = importlib.util.spec_from_file_location(
        "vex014_existing_pure_closure",
        ROOT / "apps/api/vayujit_api/intelligence/sourcing_closure.py",
    )
    assert closure_spec and closure_spec.loader
    closure = importlib.util.module_from_spec(closure_spec)
    closure_spec.loader.exec_module(closure)
    existing_path = "apps/api/tests/test_intelligence_sourcing_economics.py"
    existing_names = {
        n.name
        for n in ast.parse((ROOT / existing_path).read_text()).body
        if isinstance(n, ast.FunctionDef) and n.name.startswith("test_")
    }
    existing = source_functions(
        existing_path,
        existing_names,
        {
            **vars(closure),
            "pytest": pytest,
            "datetime": datetime,
            "UTC": UTC,
            "timedelta": timedelta,
        },
    )
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(IntegrityTests)
    for name in sorted(existing_names):
        suite.addTest(
            unittest.FunctionTestCase(
                existing[name], description="Existing pure economics: " + name
            )
        )
    result = unittest.TextTestRunner(verbosity=1).run(suite)
    assert not any(
        name in sys.modules
        for name in [
            "vayujit_api.main",
            "vayujit_api.core.database",
            "vayujit_api.core.config",
        ]
    ), "APPLICATION_CONFIG_OR_DATABASE_IMPORTED"
    out = ROOT / "tmp/qa-vex014-evidence" / f"backend-{int(time.time()*1000)}"
    out.mkdir(parents=True)
    fixtures = {
        "incomplete": project(),
        "incompatible": project([quote(), quote(2, currency="USD")]),
        "expired": project([quote(valid_until=AT - timedelta(days=1)), quote(2)]),
        "empty": project([]),
        "precision": project([quote(unit_price=Decimal("12345678901234.5678")), quote(2)]),
    }
    fixtures["other_rfq"] = project_legacy_quotes(
        rfq_id=str(uuid.UUID(int=999)),
        requirement_version=1,
        requirement_payload={"target_quantity": 200},
        quotes=[
            quote(id=uuid.UUID(int=111), rfq_id=uuid.UUID(int=999)),
            quote(2, id=uuid.UUID(int=112), rfq_id=uuid.UUID(int=999)),
        ],
        evaluated_at=AT,
    )
    fixtures["canonical_comparable_metric"] = canonical["_metric_comparisons"](
        cost_rows(), "COMPARABLE"
    )
    (out / "cases.json").write_text(json.dumps(fixtures, default=str, indent=2), encoding="utf-8")
    report = {
        "scope": "REAL_SOURCE_FUNCTIONS_AND_ROUTING_WITH_SYNTHETIC_AUTH_QUERY_SESSION_NO_DATABASE",
        "tests": result.testsRun,
        "failures": len(result.failures),
        "errors": len(result.errors),
        "skipped": len(result.skipped),
        "fixture_file": str((out / "cases.json").relative_to(ROOT)),
        "app_config_or_database_imported": False,
        "existing_pure_economics_regressions": len(existing_names),
        "source_extraction": "Unmodified AST service/router/auth/canonical pure functions. "
        "Pure projection loaded directly, without the package initializer. "
        "App/config/database imports denied; no PostgreSQL/transaction proof.",
    }
    report["source_sha256"] = {
        p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest()
        for p in [
            "apps/api/vayujit_api/intelligence/legacy_quote_comparability.py",
            "apps/api/vayujit_api/intelligence/sourcing_service.py",
        ]
    }
    (out / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(
        json.dumps(
            {
                "out": str(out),
                "tests": result.testsRun,
                "failures": len(result.failures),
                "errors": len(result.errors),
            }
        )
    )
    sys.exit(0 if result.wasSuccessful() else 1)
