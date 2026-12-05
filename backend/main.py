"""FastAPI application entrypoint for SG Commute Concierge."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import CORS_ORIGINS, GEMINI_LIVE_MODEL
from live_bridge import handle_live_websocket
from transport_tools import (
    check_train_disruptions,
    clear_disruption_simulation,
    close_http_client,
    simulate_disruption,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Manage startup and shutdown resources."""
    yield
    await close_http_client()


app = FastAPI(
    title="SG Commute Concierge API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SimulateDisruptionRequest(BaseModel):
    """Payload for triggering or clearing a simulated MRT disruption."""

    action: str = Field(default="simulate", pattern="^(simulate|clear)$")
    line_code: str = Field(default="NSL")
    affected_stations: list[str] = Field(
        default_factory=lambda: ["Orchard", "Somerset", "Dhoby Ghaut"]
    )
    message: str = Field(
        default="Track fault between Orchard and Dhoby Ghaut. Free bridging bus available."
    )


@app.get("/api/health")
async def health_check() -> dict[str, Any]:
    """Return service health and current train disruption summary."""
    disruption_state = await check_train_disruptions()
    return {
        "status": "ok",
        "model": GEMINI_LIVE_MODEL,
        "train_service": disruption_state,
    }


@app.post("/api/simulate")
async def simulate_disruption_endpoint(
    payload: SimulateDisruptionRequest,
) -> dict[str, Any]:
    """Trigger or clear an in-memory simulated MRT disruption for live demos."""
    if payload.action == "clear":
        return await clear_disruption_simulation()

    return await simulate_disruption(
        line_code=payload.line_code,
        affected_stations=payload.affected_stations,
        message=payload.message,
    )


@app.websocket("/ws/live")
async def live_websocket_endpoint(websocket: WebSocket) -> None:
    """Bidirectional WebSocket bridge for Gemini Live audio and tool UI updates."""
    await handle_live_websocket(websocket)
