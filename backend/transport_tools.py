"""Async transport and weather tools for SG Commute Concierge.

Integrates with:
- LTA DataMall v3 (TrainServiceAlerts, BusArrival)
- OneMap API v2 (Authentication, Elastic Search geocoding, Public Transport Routing)
- data.gov.sg v2 (2-hour weather forecast)
"""

from __future__ import annotations

import asyncio
import logging
import re
import time
import uuid
from datetime import datetime, timedelta
from typing import Any, Awaitable, Callable

import httpx

from config import (
    DATAGOV_WEATHER_URL,
    LTA_ACCOUNT_KEY,
    LTA_BUS_ARRIVAL_URL,
    LTA_TRAIN_ALERTS_URL,
    ONEMAP_API_KEY,
    ONEMAP_AUTH_URL,
    ONEMAP_EMAIL,
    ONEMAP_PASSWORD,
    ONEMAP_ROUTE_URL,
    ONEMAP_SEARCH_URL,
    SGT_TZ,
)

logger = logging.getLogger(__name__)

# In-memory simulated disruptions for live stage demos
SIMULATED_DISRUPTIONS: list[dict[str, Any]] = []

# In-memory crowdsourced localized delays (strictly capped at 30 minutes)
MAX_LOCALIZED_DELAY_MINUTES = 30
CROWD_REPORTS: list[dict[str, Any]] = []

# In-memory OneMap JWT cache
_onemap_token_cache: dict[str, Any] = {
    "token": None,
    "expires_at": 0.0,
}

# Shared async HTTP client (initialized lazily)
_http_client: httpx.AsyncClient | None = None

BUS_LOAD_MAP: dict[str, str] = {
    "SEA": "Seats Available",
    "SDA": "Standing Available",
    "LSD": "Limited Standing",
}


def get_http_client() -> httpx.AsyncClient:
    """Return a shared httpx.AsyncClient with sensible timeouts."""
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(timeout=httpx.Timeout(12.0, connect=5.0))
    return _http_client


async def close_http_client() -> None:
    """Close the shared httpx.AsyncClient on application shutdown."""
    global _http_client
    if _http_client is not None and not _http_client.is_closed:
        await _http_client.aclose()
        _http_client = None


def _now_sgt() -> datetime:
    """Return the current datetime in Singapore Standard Time (UTC+8)."""
    return datetime.now(SGT_TZ)


def _minutes_until(iso_timestamp: str, now_sgt: datetime) -> int | None:
    """Convert an ISO-8601 timestamp string into non-negative minutes from now."""
    if not iso_timestamp:
        return None
    try:
        dt = datetime.fromisoformat(iso_timestamp)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=SGT_TZ)
        diff_seconds = (dt - now_sgt).total_seconds()
        return max(0, round(diff_seconds / 60))
    except ValueError:
        return None


async def check_train_disruptions() -> dict[str, Any]:
    """Check LTA DataMall TrainServiceAlerts and merge with simulated disruptions."""
    now_iso = _now_sgt().isoformat()
    live_disruptions: list[dict[str, Any]] = []
    warning: str | None = None

    if not LTA_ACCOUNT_KEY:
        warning = "LTA_ACCOUNT_KEY is not configured; returning simulated state only."
    else:
        try:
            client = get_http_client()
            resp = await client.get(
                LTA_TRAIN_ALERTS_URL,
                headers={"AccountKey": LTA_ACCOUNT_KEY, "accept": "application/json"},
            )
            resp.raise_for_status()
            payload = resp.json()
            value = payload.get("value", {})

            # LTA Status == 1 means normal service; Status == 2 means disrupted
            if isinstance(value, dict) and value.get("Status") == 2:
                affected_segments = value.get("AffectedSegments", []) or []
                messages = value.get("Message", []) or []
                for seg in affected_segments:
                    stations_raw = seg.get("Stations", "")
                    stations = [
                        s.strip() for s in stations_raw.split(",") if s.strip()
                    ]
                    msg_text = (
                        messages[0].get("Content", "")
                        if messages and isinstance(messages[0], dict)
                        else "Train service disruption reported."
                    )
                    live_disruptions.append(
                        {
                            "line_code": seg.get("Line", "UNKNOWN"),
                            "direction": seg.get("Direction", ""),
                            "affected_stations": stations,
                            "free_public_bus": seg.get("FreePublicBus", ""),
                            "free_mrt_shuttle": seg.get("FreeMRTShuttle", ""),
                            "message": msg_text,
                            "source": "lta_datamall",
                        }
                    )
        except Exception as exc:
            logger.warning("Failed to fetch LTA TrainServiceAlerts: %s", exc)
            warning = f"LTA TrainServiceAlerts lookup failed: {exc}"

    active_crowd_reports = _prune_expired_crowd_reports()
    merged = [*SIMULATED_DISRUPTIONS, *live_disruptions]
    result: dict[str, Any] = {
        "status": "disrupted" if merged else "normal",
        "disruptions": merged,
        "localized_delays": active_crowd_reports,
        "simulated_count": len(SIMULATED_DISRUPTIONS),
        "live_count": len(live_disruptions),
        "crowd_report_count": len(active_crowd_reports),
        "checked_at": now_iso,
    }
    if warning:
        result["warning"] = warning
    return result


async def _get_onemap_token() -> str:
    """Return OneMap API token from ONEMAP_API_KEY, or authenticate via email/password."""
    if ONEMAP_API_KEY:
        return ONEMAP_API_KEY

    now = time.time()
    cached_token = _onemap_token_cache.get("token")
    expires_at = float(_onemap_token_cache.get("expires_at", 0.0))

    if cached_token and now < expires_at - 60:
        return str(cached_token)

    if not ONEMAP_EMAIL or not ONEMAP_PASSWORD:
        raise RuntimeError(
            "ONEMAP_API_KEY must be configured for OneMap routing."
        )

    client = get_http_client()
    resp = await client.post(
        ONEMAP_AUTH_URL,
        json={"email": ONEMAP_EMAIL, "password": ONEMAP_PASSWORD},
    )
    resp.raise_for_status()
    data = resp.json()

    token = data.get("access_token")
    if not token:
        raise RuntimeError(f"OneMap auth failed: {data}")

    # OneMap tokens typically last 3 days; expiry_timestamp is epoch seconds
    expiry_raw = data.get("expiry_timestamp")
    try:
        expires_ts = float(expiry_raw) if expiry_raw else now + 3600 * 24
    except (TypeError, ValueError):
        expires_ts = now + 3600 * 24

    _onemap_token_cache["token"] = token
    _onemap_token_cache["expires_at"] = expires_ts
    return str(token)


async def _geocode_onemap(query: str, token: str) -> dict[str, Any]:
    """Geocode a Singapore place name, postal code, or MRT station via OneMap."""
    client = get_http_client()
    resp = await client.get(
        ONEMAP_SEARCH_URL,
        headers={"Authorization": token},
        params={
            "searchVal": query,
            "returnGeom": "Y",
            "getAddrDetails": "Y",
            "pageNum": 1,
        },
    )
    resp.raise_for_status()
    data = resp.json()
    results = data.get("results", [])
    if not results:
        raise ValueError(f"Could not geocode location: '{query}'")

    top = results[0]
    return {
        "query": query,
        "name": top.get("SEARCHVAL") or top.get("BUILDING") or query,
        "address": top.get("ADDRESS", ""),
        "latitude": top.get("LATITUDE"),
        "longitude": top.get("LONGITUDE"),
    }


_MRT_NEAREST_BUS_STOP: dict[str, str] = {
    "CC24": "18331",
    "KENT RIDGE": "18331",
    "NS22": "09048",
    "TE14": "09048",
    "ORCHARD": "09048",
    "NS9": "46009",
    "TE2": "46009",
    "WOODLANDS": "46009",
    "NS27": "03391",
    "TE20": "03391",
    "CC33": "03391",
    "MARINA BAY": "03391",
    "NS17": "53231",
    "CC15": "53231",
    "BISHAN": "53231",
    "CC27": "15141",
    "LABRADOR PARK": "15141",
    "NS1": "28009",
    "EW24": "28009",
    "JURONG EAST": "28009",
    "NE17": "65009",
    "PUNGGOL": "65009",
    "NE18": "65259",
    "PUNGGOL COAST": "65259",
    "EW8": "81111",
    "CC9": "81111",
    "PAYA LEBAR": "81111",
    "NS26": "03019",
    "EW14": "03019",
    "RAFFLES PLACE": "03019",
    "NS25": "04167",
    "EW13": "04167",
    "CITY HALL": "04167",
    "NS24": "08057",
    "NE6": "08057",
    "CC1": "08057",
    "DHOBY GHAUT": "08057",
    "EW12": "01113",
    "DT14": "01113",
    "BUGIS": "01113",
    "EW16": "05019",
    "NE3": "05019",
    "TE17": "05019",
    "OUTRAM PARK": "05019",
    "NE1": "14141",
    "CC29": "14141",
    "HARBOURFRONT": "14141",
    "EW2": "75009",
    "DT32": "75009",
    "TAMPINES": "75009",
}


def _extract_stop_code(
    stop_obj: dict[str, Any] | None, leg_mode: str = "BUS"
) -> str | None:
    """Extract a 5-digit numeric Singapore bus stop code from a BUS leg endpoint."""
    if leg_mode != "BUS" or not isinstance(stop_obj, dict):
        return None
    stop_code = stop_obj.get("stopCode")
    if stop_code is not None:
        candidate = str(stop_code).strip()
        if candidate.isdigit() and len(candidate) == 5:
            return candidate
    stop_id = stop_obj.get("stopId")
    if isinstance(stop_id, str) and ":" in stop_id:
        candidate = stop_id.split(":")[-1].strip()
        if candidate.isdigit() and len(candidate) == 5:
            return candidate
    return None


async def _resolve_bus_stop_code(raw_code: str) -> tuple[str | None, str | None]:
    """Resolve a raw stop code or MRT station code/name to the nearest 5-digit bus stop code."""
    cleaned = str(raw_code).strip()
    if cleaned.isdigit() and len(cleaned) == 5:
        return cleaned, None

    upper_key = cleaned.upper().replace(" MRT", "").strip()
    if upper_key in _MRT_NEAREST_BUS_STOP:
        return _MRT_NEAREST_BUS_STOP[upper_key], cleaned

    try:
        token = await _get_onemap_token()
        geo: dict[str, Any] | None = None
        for query_variant in (cleaned, f"{cleaned} BUS STOP", f"{cleaned} MRT"):
            try:
                geo = await _geocode_onemap(query_variant, token)
                break
            except Exception:
                continue

        if geo:
            # Check if OneMap's SEARCHVAL already includes a 5-digit bus stop code
            match = re.search(r"\b(\d{5})\b", str(geo.get("name", "")))
            if match:
                return match.group(1), cleaned

            lat, lng = geo.get("latitude"), geo.get("longitude")
            if lat and lng:
                client = get_http_client()
                resp = await client.get(
                    "https://www.onemap.gov.sg/api/public/nearby/busStops",
                    headers={"Authorization": token},
                    params={
                        "latitude": lat,
                        "longitude": lng,
                        "radius_in_meters": 400,
                    },
                )
                if resp.is_success:
                    stops = resp.json()
                    if isinstance(stops, list) and stops:
                        first_id = str(stops[0].get("id", "")).strip()
                        if first_id.isdigit() and len(first_id) == 5:
                            return first_id, cleaned
    except Exception as exc:
        logger.warning("Failed to resolve nearest bus stop for '%s': %s", raw_code, exc)

    return None, cleaned


async def get_alternative_route(
    origin: str, destination: str, mode: str = "bus"
) -> dict[str, Any]:
    """Calculate public transport routes between origin and destination via OneMap."""
    normalized_mode = "BUS" if mode.strip().lower() == "bus" else "TRANSIT"
    try:
        token = await _get_onemap_token()
        origin_geo, dest_geo = await asyncio.gather(
            _geocode_onemap(origin, token),
            _geocode_onemap(destination, token),
        )

        now_sgt = _now_sgt()
        date_str = now_sgt.strftime("%m-%d-%Y")
        time_str = now_sgt.strftime("%H:%M:%S")

        client = get_http_client()
        resp = await client.get(
            ONEMAP_ROUTE_URL,
            headers={"Authorization": token},
            params={
                "start": f"{origin_geo['latitude']},{origin_geo['longitude']}",
                "end": f"{dest_geo['latitude']},{dest_geo['longitude']}",
                "routeType": "pt",
                "date": date_str,
                "time": time_str,
                "mode": normalized_mode,
                "numItineraries": 3,
            },
        )
        resp.raise_for_status()
        payload = resp.json()
    except Exception as exc:
        logger.warning("OneMap routing error: %s", exc)
        return {
            "error": str(exc),
            "origin": origin,
            "destination": destination,
            "mode": normalized_mode,
            "itineraries": [],
        }

    plan = payload.get("plan", {})
    raw_itineraries = plan.get("itineraries", []) or []

    parsed_itineraries: list[dict[str, Any]] = []
    for itin in raw_itineraries[:3]:
        duration_mins = round((itin.get("duration", 0) or 0) / 60)
        walk_distance_m = round(itin.get("walkDistance", 0) or 0)
        transfers = itin.get("transfers", 0)

        legs: list[dict[str, Any]] = []
        boarding_stop_codes: list[str] = []

        for leg in itin.get("legs", []) or []:
            from_info = leg.get("from", {}) or {}
            to_info = leg.get("to", {}) or {}
            leg_mode = leg.get("mode", "WALK")
            stop_code = _extract_stop_code(from_info, leg_mode)

            if leg_mode == "BUS" and stop_code:
                boarding_stop_codes.append(stop_code)

            legs.append(
                {
                    "mode": leg_mode,
                    "route": leg.get("route") or leg.get("routeShortName") or "",
                    "from_name": from_info.get("name", "Origin"),
                    "to_name": to_info.get("name", "Destination"),
                    "stop_code": stop_code,
                    "duration_mins": max(1, round((leg.get("duration", 0) or 0) / 60)),
                    "distance_m": round(leg.get("distance", 0) or 0),
                }
            )

        parsed_itineraries.append(
            {
                "duration_mins": duration_mins,
                "walk_distance_m": walk_distance_m,
                "transfers": transfers,
                "boarding_stop_codes": boarding_stop_codes,
                "legs": legs,
            }
        )

    return {
        "origin": origin_geo["name"],
        "destination": dest_geo["name"],
        "mode": normalized_mode,
        "queried_at": _now_sgt().isoformat(),
        "recommended": parsed_itineraries[0] if parsed_itineraries else None,
        "itineraries": parsed_itineraries,
    }


async def get_bus_arrivals(
    bus_stop_code: str, service_no: str | None = None
) -> dict[str, Any]:
    """Fetch live bus arrival timings and crowd load levels from LTA DataMall v3."""
    now_sgt = _now_sgt()
    if not LTA_ACCOUNT_KEY:
        return {
            "bus_stop_code": bus_stop_code,
            "services": [],
            "checked_at": now_sgt.isoformat(),
            "error": "LTA_ACCOUNT_KEY is not configured.",
        }

    resolved_code, resolved_from = await _resolve_bus_stop_code(bus_stop_code)
    if not resolved_code:
        return {
            "bus_stop_code": bus_stop_code,
            "services": [],
            "checked_at": now_sgt.isoformat(),
            "error": (
                f"'{bus_stop_code}' is not a valid 5-digit bus stop code and no "
                "nearby bus stop could be resolved."
            ),
        }

    params: dict[str, str] = {"BusStopCode": resolved_code}
    if service_no:
        params["ServiceNo"] = str(service_no).strip()

    try:
        client = get_http_client()
        resp = await client.get(
            LTA_BUS_ARRIVAL_URL,
            headers={"AccountKey": LTA_ACCOUNT_KEY, "accept": "application/json"},
            params=params,
        )
        resp.raise_for_status()
        payload = resp.json()
    except Exception as exc:
        logger.warning("LTA BusArrival lookup failed: %s", exc)
        return {
            "bus_stop_code": bus_stop_code,
            "services": [],
            "checked_at": now_sgt.isoformat(),
            "error": f"LTA BusArrival lookup failed: {exc}",
        }

    services_out: list[dict[str, Any]] = []
    for svc in payload.get("Services", []) or []:
        arrivals: list[dict[str, Any]] = []
        for slot_key in ("NextBus", "NextBus2", "NextBus3"):
            slot = svc.get(slot_key)
            if not isinstance(slot, dict) or not slot.get("EstimatedArrival"):
                continue
            mins = _minutes_until(slot["EstimatedArrival"], now_sgt)
            load_code = slot.get("Load", "")
            arrivals.append(
                {
                    "eta_minutes": mins,
                    "estimated_arrival": slot["EstimatedArrival"],
                    "load_code": load_code,
                    "load_label": BUS_LOAD_MAP.get(load_code, "Unknown"),
                    "type": slot.get("Type", ""),
                    "feature": slot.get("Feature", ""),
                }
            )

        services_out.append(
            {
                "service_no": svc.get("ServiceNo", ""),
                "operator": svc.get("Operator", ""),
                "arrivals": arrivals,
            }
        )

    result: dict[str, Any] = {
        "bus_stop_code": payload.get("BusStopCode", resolved_code),
        "services": services_out,
        "checked_at": now_sgt.isoformat(),
    }
    if resolved_from:
        result["resolved_from"] = resolved_from
    return result


async def check_weather(planning_area: str) -> dict[str, Any]:
    """Fetch 2-hour Singapore weather forecast from data.gov.sg (no API key needed)."""
    try:
        client = get_http_client()
        resp = await client.get(DATAGOV_WEATHER_URL)
        resp.raise_for_status()
        payload = resp.json()
    except Exception as exc:
        logger.warning("data.gov.sg weather lookup failed: %s", exc)
        return {
            "planning_area": planning_area,
            "forecast": "Unavailable",
            "error": f"Weather lookup failed: {exc}",
        }

    data = payload.get("data", {})
    items = data.get("items", []) or []
    if not items:
        return {
            "planning_area": planning_area,
            "forecast": "Unavailable",
            "error": "No weather forecast items returned.",
        }

    latest = items[0]
    forecasts = latest.get("forecasts", []) or []
    valid_period = latest.get("valid_period", {})

    query_lower = planning_area.strip().lower()
    exact_match = next(
        (f for f in forecasts if f.get("area", "").lower() == query_lower), None
    )
    partial_match = next(
        (f for f in forecasts if query_lower in f.get("area", "").lower()), None
    )
    matched = exact_match or partial_match

    if matched:
        return {
            "requested_area": planning_area,
            "planning_area": matched.get("area"),
            "forecast": matched.get("forecast"),
            "valid_period": valid_period,
            "checked_at": _now_sgt().isoformat(),
        }

    # Fallback: return islandwide sample if area name didn't match
    return {
        "requested_area": planning_area,
        "planning_area": forecasts[0].get("area") if forecasts else planning_area,
        "forecast": forecasts[0].get("forecast") if forecasts else "Unknown",
        "note": f"Area '{planning_area}' not found; showing nearest/default area.",
        "available_areas": [f.get("area") for f in forecasts[:10]],
        "valid_period": valid_period,
        "checked_at": _now_sgt().isoformat(),
    }


async def simulate_disruption(
    line_code: str, affected_stations: list[str], message: str
) -> dict[str, Any]:
    """Add or update a simulated MRT disruption in memory for stage demos."""
    normalized_code = line_code.strip().upper()
    entry = {
        "line_code": normalized_code,
        "affected_stations": affected_stations,
        "message": message,
        "source": "simulated",
        "created_at": _now_sgt().isoformat(),
    }
    # Replace existing simulation for the same line_code to keep state clean
    SIMULATED_DISRUPTIONS[:] = [
        d for d in SIMULATED_DISRUPTIONS if d.get("line_code") != normalized_code
    ]
    SIMULATED_DISRUPTIONS.append(entry)

    return {
        "status": "disrupted",
        "disruptions": list(SIMULATED_DISRUPTIONS),
        "simulated_count": len(SIMULATED_DISRUPTIONS),
        "checked_at": _now_sgt().isoformat(),
    }


async def clear_disruption_simulation() -> dict[str, Any]:
    """Clear all in-memory simulated MRT disruptions."""
    SIMULATED_DISRUPTIONS.clear()
    return {
        "status": "normal",
        "disruptions": [],
        "simulated_count": 0,
        "checked_at": _now_sgt().isoformat(),
    }


def _prune_expired_crowd_reports() -> list[dict[str, Any]]:
    """Remove crowdsourced reports whose 30-minute window has expired and return active ones."""
    now = _now_sgt()
    active: list[dict[str, Any]] = []
    for report in CROWD_REPORTS:
        try:
            expires_at = datetime.fromisoformat(str(report["expires_at"]))
            remaining_mins = max(
                0, round((expires_at - now).total_seconds() / 60)
            )
            if remaining_mins > 0:
                updated = {**report, "remaining_minutes": remaining_mins}
                active.append(updated)
        except Exception:
            continue
    CROWD_REPORTS[:] = active
    return list(active)


async def report_localized_delay(
    line_code: str,
    station_name: str,
    delay_minutes: int,
    note: str = "",
) -> dict[str, Any]:
    """Record a crowdsourced localized MRT delay strictly capped at 30 minutes."""
    try:
        mins = int(delay_minutes)
    except (TypeError, ValueError):
        return {
            "accepted": False,
            "error": "delay_minutes must be an integer between 1 and 30.",
            "reports": _prune_expired_crowd_reports(),
        }

    if mins < 1 or mins > MAX_LOCALIZED_DELAY_MINUTES:
        return {
            "accepted": False,
            "error": (
                f"Localized crowdsource reports must be between 1 and "
                f"{MAX_LOCALIZED_DELAY_MINUTES} minutes. Delays exceeding 30 minutes "
                "are handled by official LTA TrainServiceAlerts."
            ),
            "reports": _prune_expired_crowd_reports(),
        }

    now = _now_sgt()
    expires_at = now + timedelta(minutes=mins)
    entry = {
        "id": str(uuid.uuid4())[:8],
        "line_code": line_code.strip().upper(),
        "station_name": station_name.strip(),
        "delay_minutes": mins,
        "remaining_minutes": mins,
        "confirm_count": 1,
        "note": note.strip() or f"Commuter-reported ~{mins} min localized delay",
        "created_at": now.isoformat(),
        "expires_at": expires_at.isoformat(),
    }

    _prune_expired_crowd_reports()
    CROWD_REPORTS.insert(0, entry)

    return {
        "accepted": True,
        "report": entry,
        "reports": list(CROWD_REPORTS),
        "checked_at": now.isoformat(),
    }


async def get_localized_delays() -> dict[str, Any]:
    """Return all active crowdsourced localized delays (auto-expiring after <=30 min)."""
    active = _prune_expired_crowd_reports()
    return {
        "reports": active,
        "count": len(active),
        "max_delay_minutes": MAX_LOCALIZED_DELAY_MINUTES,
        "checked_at": _now_sgt().isoformat(),
    }


async def confirm_localized_delay(report_id: str) -> dict[str, Any]:
    """Increment the commuter verification count for an active localized delay."""
    _prune_expired_crowd_reports()
    for report in CROWD_REPORTS:
        if report.get("id") == report_id:
            report["confirm_count"] = int(report.get("confirm_count", 1)) + 1
            return {
                "accepted": True,
                "report": report,
                "reports": list(CROWD_REPORTS),
                "checked_at": _now_sgt().isoformat(),
            }
    return {
        "accepted": False,
        "error": f"Report '{report_id}' not found or expired.",
        "reports": list(CROWD_REPORTS),
        "checked_at": _now_sgt().isoformat(),
    }


ToolFn = Callable[..., Awaitable[dict[str, Any]]]

TOOL_REGISTRY: dict[str, ToolFn] = {
    "check_train_disruptions": check_train_disruptions,
    "get_alternative_route": get_alternative_route,
    "get_bus_arrivals": get_bus_arrivals,
    "check_weather": check_weather,
    "simulate_disruption": simulate_disruption,
    "clear_disruption_simulation": clear_disruption_simulation,
    "report_localized_delay": report_localized_delay,
    "get_localized_delays": get_localized_delays,
}
