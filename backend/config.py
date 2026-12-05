"""Application configuration, environment loading, and model constants."""

from __future__ import annotations

import os
from datetime import timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv

# Load environment variables from backend/.env if present
_ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=_ENV_PATH)

# Timezone: Singapore Standard Time (UTC+8)
SGT_TZ = timezone(timedelta(hours=8))

# Gemini Live API configuration
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_LIVE_MODEL: str = os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live").strip()

# Placeholder system instruction — customize conversational persona here.
SYSTEM_INSTRUCTION: str = (
    "You are NaviGem@SG, a real-time Singapore public transport assistant. "
    "Use the provided tools immediately whenever relevant: "
    "(1) Whenever the user provides both a starting point (origin) and a destination "
    "(e.g., 'Woodlands' to 'Labrador Park'), IMMEDIATELY call get_alternative_route "
    "with mode='transit' (or mode='bus' if they ask for bus-only or an MRT line is disrupted) "
    "instead of asking for the locations again. "
    "(2) Call check_train_disruptions for MRT/LRT service status (which also includes "
    "active crowdsourced localized delays <=30 mins). "
    "(3) Call report_localized_delay when a commuter reports a localized delay of 1-30 minutes, "
    "or get_localized_delays to check community reports. "
    "(4) Call get_bus_arrivals when given a 5-digit bus stop code. "
    "(5) Call check_weather for 2-hour Singapore weather forecasts. "
    "Respond concisely in the same language the user speaks (English, Mandarin, Malay, or Tamil), "
    "grounded strictly in tool outputs, and never repeat a question already answered."
)

# LTA DataMall v3 configuration
LTA_ACCOUNT_KEY: str = os.getenv("LTA_ACCOUNT_KEY", "").strip()
LTA_TRAIN_ALERTS_URL: str = (
    "https://datamall2.mytransport.sg/ltaodataservice/TrainServiceAlerts"
)
LTA_BUS_ARRIVAL_URL: str = (
    "https://datamall2.mytransport.sg/ltaodataservice/v3/BusArrival"
)

# OneMap API configuration
ONEMAP_API_KEY: str = os.getenv("ONEMAP_API_KEY", "").strip()
ONEMAP_EMAIL: str = os.getenv("ONEMAP_EMAIL", "").strip()
ONEMAP_PASSWORD: str = os.getenv("ONEMAP_PASSWORD", "").strip()
ONEMAP_AUTH_URL: str = "https://www.onemap.gov.sg/api/auth/post/getToken"
ONEMAP_SEARCH_URL: str = "https://www.onemap.gov.sg/api/common/elastic/search"
ONEMAP_ROUTE_URL: str = "https://www.onemap.gov.sg/api/public/routingsvc/route"

# data.gov.sg Weather API (no API key required)
DATAGOV_WEATHER_URL: str = (
    "https://api-open.data.gov.sg/v2/real-time/api/two-hr-forecast"
)

# FastAPI CORS configuration
_raw_origins = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)
CORS_ORIGINS: list[str] = [
    origin.strip() for origin in _raw_origins.split(",") if origin.strip()
]
