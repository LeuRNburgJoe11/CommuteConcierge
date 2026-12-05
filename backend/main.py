"""FastAPI application entrypoint for SG Commute Concierge."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from config import CORS_ORIGINS, GEMINI_LIVE_MODEL
from live_bridge import handle_live_websocket
from transport_tools import (
    check_train_disruptions,
    clear_disruption_simulation,
    close_http_client,
    confirm_localized_delay,
    get_alternative_route,
    get_bus_arrivals,
    get_localized_delays,
    report_localized_delay,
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


class CrowdReportRequest(BaseModel):
    """Payload for reporting a crowdsourced localized MRT delay (<= 30 min)."""

    line_code: str = Field(default="NSL")
    station_name: str = Field(min_length=1)
    delay_minutes: int = Field(ge=1, le=30)
    note: str = Field(default="")


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    """Lightweight Cloud Run liveness check."""
    return {"status": "ok"}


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


@app.get("/api/crowd-reports")
async def list_crowd_reports_endpoint() -> dict[str, Any]:
    """Return active crowdsourced localized MRT delays (<= 30 minutes)."""
    return await get_localized_delays()


@app.post("/api/crowd-reports")
async def create_crowd_report_endpoint(
    payload: CrowdReportRequest,
) -> dict[str, Any]:
    """Create a crowdsourced localized MRT delay report (capped at 30 minutes)."""
    return await report_localized_delay(
        line_code=payload.line_code,
        station_name=payload.station_name,
        delay_minutes=payload.delay_minutes,
        note=payload.note,
    )


@app.post("/api/crowd-reports/{report_id}/confirm")
async def confirm_crowd_report_endpoint(report_id: str) -> dict[str, Any]:
    """Upvote/confirm an active crowdsourced localized delay."""
    return await confirm_localized_delay(report_id)


@app.get("/api/bus-arrivals")
async def bus_arrivals_endpoint(
    bus_stop_code: str,
    service_no: str | None = None,
) -> dict[str, Any]:
    """Direct LTA DataMall v3 bus arrival lookup for pinned quick-stop buttons."""
    return await get_bus_arrivals(
        bus_stop_code=bus_stop_code,
        service_no=service_no,
    )


@app.get("/api/route")
async def route_endpoint(
    origin: str,
    destination: str,
    mode: str = "transit",
) -> dict[str, Any]:
    """Direct OneMap transit routing endpoint for instant interactive map clicks."""
    return await get_alternative_route(
        origin=origin,
        destination=destination,
        mode=mode,
    )


@app.websocket("/ws/live")
async def live_websocket_endpoint(websocket: WebSocket) -> None:
    """Bidirectional WebSocket bridge for Gemini Live audio and tool UI updates."""
    await handle_live_websocket(websocket)


_FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _FRONTEND_DIST.is_dir():
    _assets_dir = _FRONTEND_DIST / "assets"
    if _assets_dir.is_dir():
        app.mount(
            "/assets",
            StaticFiles(directory=str(_assets_dir)),
            name="frontend-assets",
        )

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str) -> FileResponse:
        """Serve built React SPA files for Cloud Run single-service hosting."""
        candidate = _FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_FRONTEND_DIST / "index.html"))
