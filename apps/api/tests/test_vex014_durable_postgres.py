"""Prepared guarded PostgreSQL replay. NOT executed without a fresh VEX014C owner grant."""

from __future__ import annotations

import json
import os
import subprocess
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
import uvicorn
from fastapi import HTTPException
from fastapi.testclient import TestClient

if os.environ.get("QA_PHASE") != "VEX014C" or not os.environ.get("QA_VEX014C_APPROVAL_REFERENCE"):
    pytest.skip("Fresh guarded VEX014C authorization required", allow_module_level=True)

import test_ai_integration as helpers
from sqlalchemy import select, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import DBAPIError
from test_ai_integration import ORIGIN, PASSWORD
from vayujit_api.core.config import get_settings
from vayujit_api.intelligence.sourcing_comparison_models import SourcingQuoteComparisonSnapshot
from vayujit_api.intelligence.sourcing_comparison_service import (
    list_saved_comparisons,
    save_comparison,
    saved_comparison,
)
from vayujit_api.intelligence.sourcing_schemas import QuoteComparisonSave, QuoteCreate
from vayujit_api.intelligence.sourcing_service import create_quote

# Mandatory before the shared client fixture can reset any tables. Reuse the
# existing signed instance/OID/marker/head probe, and bind BOTH app/test URLs.
_folder = Path(os.environ.get("QA_VEX014C_EVIDENCE_DIR", "")).resolve()
_token = _folder.name
assert len(_token) == 16 and all(c in "0123456789abcdef" for c in _token)
for _url in [os.environ.get("VAYUJIT_TEST_DATABASE_URL", ""), get_settings().database_url]:
    _parsed = make_url(_url)
    assert (_parsed.host, _parsed.port, _parsed.username, _parsed.database) == (
        "127.0.0.1",
        55432,
        "vayujit_qa_admin",
        "vayujit_qa" + _token + "_test",
    )
_probe = subprocess.run(
    ["node", "qa/vex014c-pg-probe.mjs", "schema", str(_folder)],
    capture_output=True,
    text=True,
    timeout=45,
)
assert _probe.returncode == 0, "Signed VEX014C pre-fixture schema guard failed"

pytestmark = pytest.mark.integration


def test_guarded_durable_comparison_auth_precision_trigger_and_concurrency(client):
    cfg = get_settings()
    assert (
        cfg.intelligence_external_provider_mode == "DISABLED"
        and cfg.intelligence_external_kill_switch
    )
    assert cfg.external_mutations_emergency_stop and not cfg.live_mutations_enabled

    def post(path, body):
        r = client.post("/api/v1" + path, json=body, headers=ORIGIN)
        assert r.status_code in {200, 201}
        return r.json()

    post(
        "/auth/setup-owner",
        {
            "full_name": "QA SYNTHETIC VEX014C",
            "email": "vex014c@example.com",
            "password": PASSWORD,
            "password_confirmation": PASSWORD,
        },
    )
    post("/brands", {"name": "QA SYNTHETIC VEX014C"})
    product = post(
        "/products",
        {
            "name": "QA SYNTHETIC comparison product",
            "product_type": "physical",
            "description": "Synthetic offline QA only, not for sale.",
        },
    )
    suppliers = [
        post(
            "/intelligence/suppliers/manual",
            {
                "display_name": "QA SYNTHETIC " + suffix,
                "supplier_type": "manufacturer",
                "country_code": "IN",
                "country": "India",
                "provenance": "Synthetic unverified local fixture",
            },
        )["id"]
        for suffix in ["A", "B"]
    ]
    requirement = post(
        "/intelligence/sourcing/requirements",
        {
            "product_id": product["id"],
            "idempotency_key": "vex014c-req",
            "payload": {"target_quantity": "100", "target_unit": "PIECE"},
        },
    )["requirement"]
    rfq = post(
        "/intelligence/sourcing/rfqs",
        {
            "requirement_id": requirement["id"],
            "requirement_version": 1,
            "title": "QA SYNTHETIC pricing",
            "supplier_ids": suppliers,
            "idempotency_key": "vex014c-rfq",
        },
    )["rfq"]
    opportunity = post(
        "/intelligence/product-opportunities",
        {
            "name": "QA SYNTHETIC comparison opportunity",
            "description": "Manually entered synthetic QA context, not live product evidence.",
            "product_id": product["id"],
            "category": "QA synthetic",
            "target_marketplace": "AMAZON_IN",
            "target_region": "IN",
            "origin": "manual",
            "notes": "DETERMINISTIC_TEST / SYNTHETIC / NOT VERIFIED",
            "idempotency_key": "vex014c-opportunity",
        },
    )
    terms = {
        "unit": "PIECE",
        "pack_size": 1,
        "pricing": "TIERS",
        "price_tiers": [
            {"quantity": 100, "amount": "10.1001"},
            {"quantity": 500, "amount": "8.0000"},
        ],
        "freight": "EXCLUDED",
        "incoterm": "EXW",
        "delivery_basis": "QA SYNTHETIC pickup",
        "lead_time_days": 5,
        "source_note": "Synthetic unverified quote reference",
    }
    quotes = []
    for index, supplier in enumerate(suppliers):
        quotes.append(
            post(
                "/intelligence/sourcing/quotes",
                {
                    "rfq_id": rfq["id"],
                    "supplier_id": supplier,
                    "quote_reference": "SYNTHETIC-" + str(index),
                    "currency": "INR",
                    "unit_price": "12345678901234.5678",
                    "moq": 50,
                    "valid_until": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
                    "commercial_terms": terms,
                    "expected_previous_version": 0,
                    "idempotency_key": "vex014c-quote-" + str(index),
                    "evidence_refs": ["synthetic:offline-quote"],
                },
            )
        )
    preview = client.get("/api/v1/intelligence/sourcing/rfqs/" + rfq["id"] + "/compare").json()
    body = {
        "product_id": product["id"],
        "expected_rfq_version": 1,
        "expected_evaluation_fingerprint": preview["evaluation_fingerprint"],
        "idempotency_key": "vex014c-save",
    }
    snapshot = post("/intelligence/sourcing/rfqs/" + rfq["id"] + "/comparisons", body)
    assert (
        post("/intelligence/sourcing/rfqs/" + rfq["id"] + "/comparisons", body)["id"]
        == snapshot["id"]
    )
    folder = Path(os.environ["QA_VEX014C_EVIDENCE_DIR"]).resolve()
    (folder / "fixture-ids.json").write_text(
        json.dumps(
            {
                "owner": snapshot["owner_id"],
                "product": product["id"],
                "snapshot": snapshot["id"],
                "rfq": rfq["id"],
                "opportunity": opportunity["id"],
            }
        ),
        encoding="utf8",
    )
    result = subprocess.run(
        ["node", "qa/vex014c-pg-probe.mjs", "readback", str(folder)],
        capture_output=True,
        text=True,
        timeout=45,
    )
    assert result.returncode == 0, "Safe read-only probe failed; see readback-proof.json"
    assert helpers.factory is not None
    owner = SimpleNamespace(id=uuid.UUID(snapshot["owner_id"]))
    # SQL immutability is a PostgreSQL trigger test, not an ORM event surrogate.
    with helpers.factory() as db:
        for operation in [
            "UPDATE intelligence_sourcing_quote_comparisons SET version=99 WHERE id=:id",
            "DELETE FROM intelligence_sourcing_quote_comparisons WHERE id=:id",
        ]:
            with pytest.raises(DBAPIError) as immutable:
                db.execute(text(operation), {"id": snapshot["id"]})
                db.flush()
            assert getattr(immutable.value.orig, "sqlstate", None) == "P0001"
            db.rollback()
    barrier = threading.Barrier(2)
    concurrent = {**body, "idempotency_key": "vex014c-concurrent"}

    def save_worker(_):
        with helpers.factory() as db:
            barrier.wait(timeout=10)
            return save_comparison(
                db, owner, uuid.UUID(rfq["id"]), QuoteComparisonSave.model_validate(concurrent)
            )["id"]

    with ThreadPoolExecutor(max_workers=2) as pool:
        ids = list(pool.map(save_worker, range(2)))
    assert ids[0] == ids[1]
    barrier = threading.Barrier(2)

    def race(kind):
        with helpers.factory() as db:
            barrier.wait(timeout=10)
            if kind == "quote":
                create_quote(
                    db,
                    owner,
                    QuoteCreate.model_validate(
                        {
                            "rfq_id": rfq["id"],
                            "supplier_id": suppliers[0],
                            "quote_reference": "SYNTHETIC revision",
                            "currency": "INR",
                            "unit_price": "12.3456",
                            "moq": 50,
                            "valid_until": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
                            "commercial_terms": terms,
                            "expected_previous_version": 1,
                            "idempotency_key": "vex014c-revised",
                        }
                    ),
                )
                return "quote"
            try:
                return save_comparison(
                    db,
                    owner,
                    uuid.UUID(rfq["id"]),
                    QuoteComparisonSave.model_validate({**body, "idempotency_key": "vex014c-race"}),
                )["id"]
            except HTTPException as exc:
                assert exc.status_code == 409
                return "CONFLICT"

    with ThreadPoolExecutor(max_workers=2) as pool:
        race_results = list(pool.map(race, ["quote", "snapshot"]))
    read = client.get("/api/v1/intelligence/sourcing/comparison-snapshots/" + snapshot["id"]).json()
    assert read["payload"] == snapshot["payload"] and read["freshness"]["status"] == "STALE"
    if race_results[1] != "CONFLICT":
        raced = client.get(
            "/api/v1/intelligence/sourcing/comparison-snapshots/" + race_results[1]
        ).json()
        assert raced["freshness"]["status"] == "STALE"
    assert client.post("/api/v1/auth/logout", headers=ORIGIN).status_code == 204
    assert (
        client.get(
            "/api/v1/intelligence/sourcing/comparison-snapshots/" + snapshot["id"]
        ).status_code
        == 401
    )
    post("/auth/login", {"email": "vex014c@example.com", "password": PASSWORD})
    assert (
        client.get("/api/v1/intelligence/sourcing/comparison-snapshots/" + snapshot["id"]).json()[
            "payload"
        ]
        == snapshot["payload"]
    )
    with helpers.factory() as db:
        assert (
            db.scalar(
                select(SourcingQuoteComparisonSnapshot.id).where(
                    SourcingQuoteComparisonSnapshot.id == uuid.UUID(snapshot["id"])
                )
            )
            is not None
        )
    with helpers.factory() as db:
        with pytest.raises(HTTPException) as forbidden:
            saved_comparison(db, SimpleNamespace(id=uuid.uuid4()), uuid.UUID(snapshot["id"]))
        assert forbidden.value.status_code == 404
        assert (
            list_saved_comparisons(db, SimpleNamespace(id=uuid.uuid4()), uuid.UUID(rfq["id"])) == []
        )

    endpoint = "/api/v1/intelligence/sourcing/rfqs/" + rfq["id"] + "/comparisons"
    with TestClient(client.app) as unauthenticated:
        assert (
            unauthenticated.get(
                "/api/v1/intelligence/sourcing/comparison-snapshots/" + snapshot["id"],
                headers={"X-Owner-Id": snapshot["owner_id"]},
            ).status_code
            == 401
        )
    assert (
        client.post(
            endpoint, json={**body, "owner_id": str(uuid.uuid4())}, headers=ORIGIN
        ).status_code
        == 422
    )
    assert (
        client.post(endpoint, json={**body, "expected_rfq_version": 2}, headers=ORIGIN).status_code
        == 409
    )
    latest = client.get("/api/v1/intelligence/sourcing/rfqs/" + rfq["id"] + "/compare").json()
    fresh_body = {
        **body,
        "expected_evaluation_fingerprint": latest["evaluation_fingerprint"],
        "idempotency_key": "vex014c-http-retry",
        "recompute_of": snapshot["id"],
    }
    cookie = client.cookies.get("vayujit_session")
    barrier = threading.Barrier(2)

    def http_retry(_):
        with TestClient(client.app) as other:
            other.cookies.set("vayujit_session", cookie)
            barrier.wait(timeout=10)
            response = other.post(endpoint, json=fresh_body, headers=ORIGIN)
            assert response.status_code == 201
            return response.json()["id"]

    with ThreadPoolExecutor(max_workers=2) as pool:
        retry_ids = list(pool.map(http_retry, range(2)))
    assert retry_ids[0] == retry_ids[1]
    child = post(endpoint.removeprefix("/api/v1"), fresh_body)
    assert child["id"] == retry_ids[0] and child["recompute_of"] == snapshot["id"]
    assert child["payload"] != snapshot["payload"]
    assert (
        client.post(endpoint, json={**fresh_body, "recompute_of": None}, headers=ORIGIN).status_code
        == 409
    )
    barrier = threading.Barrier(2)

    def http_race(kind):
        with TestClient(client.app) as other:
            other.cookies.set("vayujit_session", cookie)
            barrier.wait(timeout=10)
            if kind == "quote":
                response = other.post(
                    "/api/v1/intelligence/sourcing/quotes",
                    json={
                        "rfq_id": rfq["id"],
                        "supplier_id": suppliers[0],
                        "quote_reference": "QA SYNTHETIC HTTP revision",
                        "currency": "INR",
                        "unit_price": "13.1111",
                        "moq": 50,
                        "valid_until": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
                        "commercial_terms": terms,
                        "expected_previous_version": 2,
                        "idempotency_key": "vex014c-http-quote",
                        "evidence_refs": ["synthetic:offline-quote"],
                    },
                    headers=ORIGIN,
                )
                assert response.status_code == 201
                return "QUOTE_REVISION_3"
            response = other.post(
                endpoint,
                json={**fresh_body, "idempotency_key": "vex014c-http-race"},
                headers=ORIGIN,
            )
            assert response.status_code in {201, 409}
            return response.json()["id"] if response.status_code == 201 else "CONFLICT"

    with ThreadPoolExecutor(max_workers=2) as pool:
        http_race_results = list(pool.map(http_race, ["quote", "snapshot"]))
    if http_race_results[1] != "CONFLICT":
        raced = client.get(
            "/api/v1/intelligence/sourcing/comparison-snapshots/" + http_race_results[1]
        ).json()
        assert raced["freshness"]["status"] == "STALE"
        assert (
            raced["payload"]["projection"]["evaluation_fingerprint"]
            == fresh_body["expected_evaluation_fingerprint"]
        )

    import socket

    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    api_port = sock.getsockname()[1]
    server = uvicorn.Server(
        uvicorn.Config(client.app, log_level="critical", access_log=False, lifespan="off")
    )
    server_thread = threading.Thread(target=lambda: server.run(sockets=[sock]), daemon=True)
    server_thread.start()
    try:
        for _ in range(100):
            if server.started:
                break
            time.sleep(0.1)
        assert server.started, "Owned HTTP app did not start"
        environment = {
            key: os.environ[key]
            for key in [
                "SystemRoot",
                "TEMP",
                "TMP",
                "PATH",
                "LOCALAPPDATA",
                "PROGRAMFILES",
                "PROGRAMFILES(X86)",
                "USERPROFILE",
                "APPDATA",
            ]
            if key in os.environ
        }
        environment.update(
            QA_VEX014C_BROWSER_EMAIL="vex014c@example.com",
            QA_VEX014C_BROWSER_PASSWORD=PASSWORD,
            QA_VEX014C_ATTEMPT=os.environ.get("QA_VEX014C_ATTEMPT", "1"),
        )
        browser_result = subprocess.run(
            ["node", "qa/vex014c-persisted-browser.mjs", str(folder), str(api_port)],
            env=environment,
            capture_output=True,
            text=True,
            timeout=300,
        )
        assert (
            browser_result.returncode == 0
        ), "Persisted browser failed; inspect safe browser report"
    finally:
        server.should_exit = True
        server_thread.join(timeout=15)
        sock.close()
        (folder / "owned-http-cleanup.json").write_text(
            json.dumps(
                {
                    "api_port": api_port,
                    "thread_stopped": not server_thread.is_alive(),
                    "raw_output_persisted": False,
                }
            )
        )
        assert not server_thread.is_alive(), "Owned HTTP API did not stop"
    result = subprocess.run(
        ["node", "qa/vex014c-pg-probe.mjs", "readback", str(folder)],
        capture_output=True,
        text=True,
        timeout=45,
    )
    assert result.returncode == 0, "Independent API/browser readback failed"
    (folder / "postgres-replay-results.json").write_text(
        json.dumps(
            {
                "status": "PASS",
                "snapshot": snapshot["id"],
                "concurrent_same_key_same_id": True,
                "concurrent_HTTP_same_key_same_id": retry_ids[0],
                "conflicting_same_key_HTTP409": True,
                "owner_filter_other_identity_404": True,
                "persisted_browser": "persisted-browser-report.json",
                "race_results": race_results,
                "HTTP_quote_snapshot_race": http_race_results,
                "real_auth_logout_fresh_login": True,
                "trigger_verified": True,
                "durability_readback": "readback-proof.json",
            }
        ),
        encoding="utf8",
    )
