"""HeartAI payments service: Square checkout links + payment webhook.

Flow
  1. Browser -> POST /checkout {package_id} with the user's Supabase access token.
  2. We verify the user, read the price from the database, create a Square payment link,
     remember (Square order id -> user, package) in checkout_sessions, and return the link.
  3. The parent pays on Square's hosted page and is sent back to the site.
  4. Square -> POST /webhooks/square. We verify Square's signature, and when the payment is
     COMPLETED we call grant_purchase, which adds the credits exactly once.

Secrets come only from environment variables (Coolify). Nothing here trusts the browser
for prices or for "payment succeeded".
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any

import httpx
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

log = logging.getLogger("heartai.payments")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

PROVIDER = "square"


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    supabase_service_role_key: str
    square_access_token: str
    square_location_id: str
    square_environment: str          # "sandbox" | "production"
    square_webhook_signature_key: str
    square_webhook_url: str          # exact URL registered in Square, e.g. https://pay.theheartai.com/webhooks/square
    frontend_url: str
    square_version: str | None

    @property
    def square_base_url(self) -> str:
        if self.square_environment == "production":
            return "https://connect.squareup.com"
        return "https://connect.squareupsandbox.com"


def _required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing environment variable {name}")
    return value


@lru_cache
def settings() -> Settings:
    environment = os.environ.get("SQUARE_ENVIRONMENT", "sandbox").strip().lower()
    if environment not in {"sandbox", "production"}:
        raise RuntimeError("SQUARE_ENVIRONMENT must be 'sandbox' or 'production'")
    return Settings(
        supabase_url=_required("SUPABASE_URL").rstrip("/"),
        supabase_service_role_key=_required("SUPABASE_SERVICE_ROLE_KEY"),
        square_access_token=_required("SQUARE_ACCESS_TOKEN"),
        square_location_id=_required("SQUARE_LOCATION_ID"),
        square_environment=environment,
        square_webhook_signature_key=_required("SQUARE_WEBHOOK_SIGNATURE_KEY"),
        square_webhook_url=_required("SQUARE_WEBHOOK_URL"),
        frontend_url=_required("FRONTEND_URL").rstrip("/"),
        square_version=os.environ.get("SQUARE_VERSION", "").strip() or None,
    )


def cors_origins() -> list[str]:
    raw = os.environ.get("CORS_ORIGINS", "https://santa.theheartai.com,http://localhost:5173")
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


app = FastAPI(title="HeartAI payments", docs_url=None, redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_methods=["POST", "GET"],
    allow_headers=["Authorization", "Content-Type"],
)


# --------------------------------------------------------------------------- Supabase helpers

def _sb_headers(extra: dict[str, str] | None = None) -> dict[str, str]:
    key = settings().supabase_service_role_key
    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    if extra:
        headers.update(extra)
    return headers


async def get_user(access_token: str) -> dict[str, Any] | None:
    """Returns the Supabase user for a browser access token, or None if invalid."""
    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.get(
            f"{settings().supabase_url}/auth/v1/user",
            headers={"apikey": settings().supabase_service_role_key, "Authorization": f"Bearer {access_token}"},
        )
    if response.status_code != 200:
        return None
    return response.json()


async def sb_select(table: str, params: dict[str, str]) -> list[dict[str, Any]]:
    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.get(f"{settings().supabase_url}/rest/v1/{table}", params=params, headers=_sb_headers())
    response.raise_for_status()
    return response.json()


async def sb_insert(table: str, row: dict[str, Any], ignore_duplicates: bool = False) -> None:
    prefer = "return=minimal"
    if ignore_duplicates:
        prefer += ",resolution=ignore-duplicates"
    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.post(
            f"{settings().supabase_url}/rest/v1/{table}", json=row, headers=_sb_headers({"Prefer": prefer})
        )
    response.raise_for_status()


async def sb_update(table: str, match: dict[str, str], values: dict[str, Any]) -> None:
    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.patch(
            f"{settings().supabase_url}/rest/v1/{table}",
            params=match,
            json=values,
            headers=_sb_headers({"Prefer": "return=minimal"}),
        )
    response.raise_for_status()


async def sb_rpc(function: str, args: dict[str, Any]) -> Any:
    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.post(
            f"{settings().supabase_url}/rest/v1/rpc/{function}", json=args, headers=_sb_headers()
        )
    response.raise_for_status()
    return response.json()


# --------------------------------------------------------------------------- Square helpers

async def create_payment_link(package: dict[str, Any], user: dict[str, Any]) -> dict[str, Any]:
    s = settings()
    credits = package["credits"]
    body: dict[str, Any] = {
        "idempotency_key": str(uuid.uuid4()),
        "quick_pay": {
            "name": f"{package['title']} ({credits} Santa video credit{'s' if credits != 1 else ''})",
            "price_money": {"amount": package["price_cents"], "currency": package["currency"].upper()},
            "location_id": s.square_location_id,
        },
        "checkout_options": {
            "redirect_url": f"{s.frontend_url}/?checkout=success",
            "ask_for_shipping_address": False,
        },
        "payment_note": f"HeartAI credits: {package['id']}",
    }
    if user.get("email"):
        body["pre_populated_data"] = {"buyer_email": user["email"]}

    headers = {"Authorization": f"Bearer {s.square_access_token}", "Content-Type": "application/json"}
    if s.square_version:
        headers["Square-Version"] = s.square_version
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(f"{s.square_base_url}/v2/online-checkout/payment-links", json=body, headers=headers)
    if response.status_code >= 400:
        log.error("Square payment link failed: %s %s", response.status_code, response.text[:500])
        raise HTTPException(status_code=502, detail="Checkout is unavailable right now. Please try again.")
    return response.json()["payment_link"]


def verify_square_signature(body: bytes, signature: str | None, signature_key: str, notification_url: str) -> bool:
    """Square signs (notification URL + raw body) with HMAC-SHA256, base64-encoded."""
    if not signature:
        return False
    digest = hmac.new(signature_key.encode(), notification_url.encode() + body, hashlib.sha256).digest()
    expected = base64.b64encode(digest).decode()
    return hmac.compare_digest(expected, signature)


# --------------------------------------------------------------------------- routes

class CheckoutRequest(BaseModel):
    package_id: str


@app.get("/health")
async def health() -> dict[str, Any]:
    return {"ok": True, "square_environment": settings().square_environment}


@app.post("/checkout")
async def checkout(request: CheckoutRequest, authorization: str | None = Header(default=None)) -> dict[str, str]:
    token = (authorization or "").removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(status_code=401, detail="Please sign in first.")
    user = await get_user(token)
    if not user or not user.get("id"):
        raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")

    packages = await sb_select(
        "packages",
        {"id": f"eq.{request.package_id}", "active": "eq.true", "select": "id,title,credits,price_cents,currency"},
    )
    if not packages:
        raise HTTPException(status_code=404, detail="That credit pack isn't available.")
    package = packages[0]

    link = await create_payment_link(package, user)
    await sb_insert(
        "checkout_sessions",
        {
            "user_id": user["id"],
            "package_id": package["id"],
            "provider": PROVIDER,
            "provider_order_id": link["order_id"],
            "payment_link_id": link.get("id"),
            "amount_cents": package["price_cents"],
            "currency": package["currency"],
        },
    )
    log.info("checkout created user=%s package=%s order=%s", user["id"], package["id"], link["order_id"])
    return {"url": link["url"]}


@app.post("/webhooks/square")
async def square_webhook(
    request: Request,
    x_square_hmacsha256_signature: str | None = Header(default=None),
) -> dict[str, Any]:
    s = settings()
    body = await request.body()
    if not verify_square_signature(body, x_square_hmacsha256_signature, s.square_webhook_signature_key, s.square_webhook_url):
        log.warning("rejected webhook with a bad signature")
        raise HTTPException(status_code=403, detail="invalid signature")

    event = json.loads(body)
    event_id = event.get("event_id") or str(uuid.uuid4())
    event_type = event.get("type", "")

    # Keep a record of every event (duplicates ignored). Processing below is idempotent anyway.
    await sb_insert(
        "webhook_events",
        {"provider": PROVIDER, "event_id": event_id, "event_type": event_type, "payload": event},
        ignore_duplicates=True,
    )

    if event_type not in {"payment.created", "payment.updated"}:
        return {"ok": True, "ignored": event_type}

    payment = (event.get("data") or {}).get("object", {}).get("payment") or {}
    if payment.get("status") != "COMPLETED":
        return {"ok": True, "status": payment.get("status")}

    order_id = payment.get("order_id")
    sessions = await sb_select(
        "checkout_sessions",
        {"provider": f"eq.{PROVIDER}", "provider_order_id": f"eq.{order_id}", "select": "*"},
    )
    if not sessions:
        log.warning("completed payment %s for unknown order %s (not from HeartAI checkout)", payment.get("id"), order_id)
        return {"ok": True, "unknown_order": True}
    session = sessions[0]

    paid = (payment.get("amount_money") or {})
    if int(paid.get("amount", 0)) < session["amount_cents"] or str(paid.get("currency", "")).lower() != session["currency"].lower():
        log.error("amount mismatch for order %s: paid %s, expected %s", order_id, paid, session["amount_cents"])
        await _mark_event(event_id, error="amount mismatch")
        return {"ok": True, "amount_mismatch": True}

    granted = await sb_rpc(
        "grant_purchase",
        {
            "p_user_id": session["user_id"],
            "p_package_id": session["package_id"],
            "p_provider": PROVIDER,
            "p_provider_order_id": order_id,
            "p_amount_cents": int(paid["amount"]),
            "p_currency": session["currency"],
        },
    )
    if session["status"] != "paid":
        await sb_update(
            "checkout_sessions",
            {"id": f"eq.{session['id']}"},
            {"status": "paid", "paid_at": datetime.now(timezone.utc).isoformat()},
        )
    await _mark_event(event_id)
    log.info("payment %s order %s granted=%s", payment.get("id"), order_id, granted)
    return {"ok": True, "granted": bool(granted)}


async def _mark_event(event_id: str, error: str | None = None) -> None:
    await sb_update(
        "webhook_events",
        {"provider": f"eq.{PROVIDER}", "event_id": f"eq.{event_id}"},
        {"processed_at": datetime.now(timezone.utc).isoformat(), "error": error},
    )
