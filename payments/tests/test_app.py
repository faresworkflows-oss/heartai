import base64
import hashlib
import hmac
import json
import os

os.environ.update(
    SUPABASE_URL="https://db.test",
    SUPABASE_SERVICE_ROLE_KEY="service-key",
    SQUARE_ACCESS_TOKEN="sq-token",
    SQUARE_LOCATION_ID="LOC1",
    SQUARE_ENVIRONMENT="sandbox",
    SQUARE_WEBHOOK_SIGNATURE_KEY="sig-key",
    SQUARE_WEBHOOK_URL="https://pay.test/webhooks/square",
    FRONTEND_URL="https://santa.test",
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import app as payments  # noqa: E402

USER_ID = "11111111-1111-1111-1111-111111111111"
PACK = {"id": "three", "title": "Santa's favorite", "credits": 3, "price_cents": 1199, "currency": "usd"}


def sign(body: bytes) -> str:
    digest = hmac.new(b"sig-key", b"https://pay.test/webhooks/square" + body, hashlib.sha256).digest()
    return base64.b64encode(digest).decode()


class FakeDB:
    def __init__(self):
        self.sessions = []
        self.events = []
        self.grants = []
        self.granted_orders = set()


@pytest.fixture
def db(monkeypatch):
    fake = FakeDB()

    async def get_user(token):
        return {"id": USER_ID, "email": "parent@example.com"} if token == "good-token" else None

    async def sb_select(table, params):
        if table == "packages":
            return [PACK] if params["id"] == "eq.three" else []
        if table == "checkout_sessions":
            order = params["provider_order_id"].removeprefix("eq.")
            return [s for s in fake.sessions if s["provider_order_id"] == order]
        raise AssertionError(table)

    async def sb_insert(table, row, ignore_duplicates=False):
        if table == "checkout_sessions":
            fake.sessions.append({"id": f"s{len(fake.sessions)}", "status": "pending", **row})
        elif table == "webhook_events":
            fake.events.append(row)

    async def sb_update(table, match, values):
        if table == "checkout_sessions":
            for s in fake.sessions:
                if f"eq.{s['id']}" == match["id"]:
                    s.update(values)

    async def sb_rpc(function, args):
        assert function == "grant_purchase"
        fake.grants.append(args)
        if args["p_provider_order_id"] in fake.granted_orders:
            return False
        fake.granted_orders.add(args["p_provider_order_id"])
        return True

    async def create_payment_link(package, user):
        return {"id": "PL1", "url": "https://square.link/u/abc", "order_id": "ORDER1"}

    for name, fn in dict(get_user=get_user, sb_select=sb_select, sb_insert=sb_insert, sb_update=sb_update,
                         sb_rpc=sb_rpc, create_payment_link=create_payment_link).items():
        monkeypatch.setattr(payments, name, fn)
    return fake


client = TestClient(payments.app)


def payment_event(status="COMPLETED", amount=1199, order_id="ORDER1", event_id="evt1"):
    return json.dumps({
        "event_id": event_id,
        "type": "payment.updated",
        "data": {"object": {"payment": {
            "id": "PAY1", "status": status, "order_id": order_id,
            "amount_money": {"amount": amount, "currency": "USD"},
        }}},
    }).encode()


def post_webhook(body, signature=None):
    return client.post("/webhooks/square", content=body,
                       headers={"x-square-hmacsha256-signature": signature or sign(body)})


def test_checkout_requires_sign_in(db):
    assert client.post("/checkout", json={"package_id": "three"}).status_code == 401
    assert client.post("/checkout", json={"package_id": "three"},
                       headers={"Authorization": "Bearer bad"}).status_code == 401


def test_checkout_unknown_package(db):
    r = client.post("/checkout", json={"package_id": "free"}, headers={"Authorization": "Bearer good-token"})
    assert r.status_code == 404


def test_checkout_creates_link_and_session(db):
    r = client.post("/checkout", json={"package_id": "three"}, headers={"Authorization": "Bearer good-token"})
    assert r.status_code == 200
    assert r.json() == {"url": "https://square.link/u/abc"}
    assert db.sessions[0]["user_id"] == USER_ID
    assert db.sessions[0]["amount_cents"] == 1199  # price comes from the database, not the browser


def test_webhook_rejects_bad_signature(db):
    body = payment_event()
    assert post_webhook(body, signature="forged").status_code == 403
    assert db.grants == []


def test_completed_payment_grants_credits_once(db):
    client.post("/checkout", json={"package_id": "three"}, headers={"Authorization": "Bearer good-token"})
    first = post_webhook(payment_event())
    retry = post_webhook(payment_event(event_id="evt2"))
    assert first.json()["granted"] is True
    assert retry.json()["granted"] is False
    assert db.sessions[0]["status"] == "paid"
    assert db.grants[0]["p_user_id"] == USER_ID and db.grants[0]["p_package_id"] == "three"


def test_pending_payment_grants_nothing(db):
    client.post("/checkout", json={"package_id": "three"}, headers={"Authorization": "Bearer good-token"})
    r = post_webhook(payment_event(status="APPROVED"))
    assert r.status_code == 200 and db.grants == []


def test_underpaid_payment_grants_nothing(db):
    client.post("/checkout", json={"package_id": "three"}, headers={"Authorization": "Bearer good-token"})
    r = post_webhook(payment_event(amount=100))
    assert r.json()["amount_mismatch"] is True and db.grants == []


def test_unknown_order_is_ignored(db):
    r = post_webhook(payment_event(order_id="NOT-OURS"))
    assert r.json()["unknown_order"] is True and db.grants == []


def test_signature_helper_matches_square_scheme():
    body = b'{"hello":"world"}'
    assert payments.verify_square_signature(body, sign(body), "sig-key", "https://pay.test/webhooks/square")
    assert not payments.verify_square_signature(body, sign(body), "sig-key", "https://other.test/webhooks/square")
    assert not payments.verify_square_signature(body, None, "sig-key", "https://pay.test/webhooks/square")
