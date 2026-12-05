"""Bidirectional Gemini Live API session manager and tool dispatcher."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from google import genai
from google.genai import types

from config import GEMINI_API_KEY, GEMINI_LIVE_MODEL, SYSTEM_INSTRUCTION
from transport_tools import (
    TOOL_REGISTRY,
    clear_disruption_simulation,
    simulate_disruption,
)

logger = logging.getLogger(__name__)

FUNCTION_DECLARATIONS: list[types.FunctionDeclaration] = [
    types.FunctionDeclaration(
        name="check_train_disruptions",
        description=(
            "Check real-time MRT and LRT train service alerts in Singapore from LTA DataMall, "
            "merged with any active simulated disruptions."
        ),
        parameters={
            "type": "OBJECT",
            "properties": {},
        },
    ),
    types.FunctionDeclaration(
        name="get_alternative_route",
        description=(
            "Find public transport routes (bus-only or bus+MRT transit) between an origin "
            "and destination in Singapore using OneMap Routing."
        ),
        parameters={
            "type": "OBJECT",
            "properties": {
                "origin": {
                    "type": "STRING",
                    "description": "Origin landmark, address, postal code, or MRT station in Singapore.",
                },
                "destination": {
                    "type": "STRING",
                    "description": "Destination landmark, address, postal code, or MRT station in Singapore.",
                },
                "mode": {
                    "type": "STRING",
                    "description": "Routing mode: 'bus' for bus-only alternatives or 'transit' for bus+MRT.",
                },
            },
            "required": ["origin", "destination"],
        },
    ),
    types.FunctionDeclaration(
        name="get_bus_arrivals",
        description=(
            "Get live bus arrival timings in minutes and crowd load levels for a 5-digit "
            "Singapore bus stop code."
        ),
        parameters={
            "type": "OBJECT",
            "properties": {
                "bus_stop_code": {
                    "type": "STRING",
                    "description": "5-digit Singapore bus stop code (e.g., '01012', '83139').",
                },
                "service_no": {
                    "type": "STRING",
                    "description": "Optional bus service number to filter by (e.g., '14', '190').",
                },
            },
            "required": ["bus_stop_code"],
        },
    ),
    types.FunctionDeclaration(
        name="check_weather",
        description=(
            "Check the 2-hour Singapore weather forecast for a given planning area "
            "(e.g., 'Orchard', 'Tampines', 'Jurong East', 'Marina South')."
        ),
        parameters={
            "type": "OBJECT",
            "properties": {
                "planning_area": {
                    "type": "STRING",
                    "description": "Singapore planning area name.",
                },
            },
            "required": ["planning_area"],
        },
    ),
    types.FunctionDeclaration(
        name="simulate_disruption",
        description=(
            "Simulate an MRT line disruption in memory for demo or testing purposes."
        ),
        parameters={
            "type": "OBJECT",
            "properties": {
                "line_code": {
                    "type": "STRING",
                    "description": "MRT line code, e.g. 'NSL', 'EWL', 'NEL', 'CCL', 'DTL', 'TEL'.",
                },
                "affected_stations": {
                    "type": "ARRAY",
                    "items": {"type": "STRING"},
                    "description": "List of affected MRT station names or codes.",
                },
                "message": {
                    "type": "STRING",
                    "description": "Human-readable disruption alert message.",
                },
            },
            "required": ["line_code", "affected_stations", "message"],
        },
    ),
    types.FunctionDeclaration(
        name="clear_disruption_simulation",
        description="Clear all simulated MRT disruptions from memory.",
        parameters={
            "type": "OBJECT",
            "properties": {},
        },
    ),
    types.FunctionDeclaration(
        name="report_localized_delay",
        description=(
            "Submit a commuter crowdsourced report for a localized MRT delay that does NOT "
            "exceed 30 minutes (1 to 30 minutes). Automatically expires after the delay window."
        ),
        parameters={
            "type": "OBJECT",
            "properties": {
                "line_code": {
                    "type": "STRING",
                    "description": "MRT line code, e.g. 'NSL', 'EWL', 'NEL', 'CCL', 'DTL', 'TEL'.",
                },
                "station_name": {
                    "type": "STRING",
                    "description": "MRT station experiencing the localized delay (e.g., 'Bishan', 'Orchard').",
                },
                "delay_minutes": {
                    "type": "INTEGER",
                    "description": "Estimated delay in minutes (strictly between 1 and 30).",
                },
                "note": {
                    "type": "STRING",
                    "description": "Optional brief reason (e.g., 'Platform crowding', 'Slow train').",
                },
            },
            "required": ["line_code", "station_name", "delay_minutes"],
        },
    ),
    types.FunctionDeclaration(
        name="get_localized_delays",
        description=(
            "List active commuter-crowdsourced localized MRT delays (<= 30 minutes)."
        ),
        parameters={
            "type": "OBJECT",
            "properties": {},
        },
    ),
]


def _build_live_config() -> types.LiveConnectConfig:
    """Build the Gemini Live API session configuration."""
    return types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        system_instruction=types.Content(
            parts=[types.Part(text=SYSTEM_INSTRUCTION)]
        ),
        tools=[types.Tool(function_declarations=FUNCTION_DECLARATIONS)],
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
    )


async def _safe_send_json(websocket: WebSocket, payload: dict[str, Any]) -> None:
    """Send JSON over WebSocket, ignoring errors if already closed."""
    try:
        await websocket.send_json(payload)
    except Exception:
        pass


async def _execute_tool_call(
    call: types.FunctionCall,
    session: Any,
    websocket: WebSocket,
) -> None:
    """Execute a Gemini tool call, update the frontend UI, and return FunctionResponse."""
    tool_name = call.name or ""
    args: dict[str, Any] = dict(call.args or {})
    logger.info("Executing tool call: %s(%s)", tool_name, args)

    await _safe_send_json(
        websocket,
        {
            "type": "tool_start",
            "tool": tool_name,
        },
    )

    fn = TOOL_REGISTRY.get(tool_name)
    if fn is None:
        result: dict[str, Any] = {"error": f"Unknown tool: {tool_name}"}
    else:
        try:
            result = await fn(**args)
        except Exception as exc:
            logger.exception("Tool '%s' raised an error", tool_name)
            result = {"error": str(exc)}

    await _safe_send_json(
        websocket,
        {
            "type": "ui_update",
            "tool": tool_name,
            "data": result,
        },
    )

    try:
        fn_response = types.FunctionResponse(
            id=call.id,
            name=tool_name,
            response=result,
        )
        await session.send_tool_response(function_responses=[fn_response])
    except Exception as exc:
        logger.warning("Failed to send tool_response for %s: %s", tool_name, exc)


async def _client_to_gemini(websocket: WebSocket, session: Any) -> None:
    """Read binary PCM16 audio or JSON control messages from browser and forward to Gemini."""
    while True:
        message = await websocket.receive()
        msg_type = message.get("type")

        if msg_type == "websocket.disconnect":
            break

        audio_bytes = message.get("bytes")
        if audio_bytes:
            await session.send_realtime_input(
                audio=types.Blob(data=audio_bytes, mime_type="audio/pcm;rate=16000")
            )
            continue

        text_data = message.get("text")
        if text_data:
            try:
                control = json.loads(text_data)
            except json.JSONDecodeError:
                logger.warning("Ignoring non-JSON text frame from client")
                continue

            event_type = control.get("type")
            if event_type == "simulate":
                result = await simulate_disruption(
                    line_code=str(control.get("line_code", "NSL")),
                    affected_stations=list(control.get("affected_stations", [])),
                    message=str(
                        control.get("message", "Simulated train service disruption.")
                    ),
                )
                await _safe_send_json(
                    websocket,
                    {
                        "type": "ui_update",
                        "tool": "simulate_disruption",
                        "data": result,
                    },
                )
            elif event_type == "clear_simulation":
                result = await clear_disruption_simulation()
                await _safe_send_json(
                    websocket,
                    {
                        "type": "ui_update",
                        "tool": "clear_disruption_simulation",
                        "data": result,
                    },
                )
            elif event_type == "audio_stream_end":
                await session.send_realtime_input(audio_stream_end=True)
            elif event_type == "text" and control.get("text"):
                prompt_text = str(control["text"])
                try:
                    await session.send_client_content(
                        turns=types.Content(
                            role="user",
                            parts=[types.Part(text=prompt_text)],
                        ),
                        turn_complete=True,
                    )
                except Exception:
                    await session.send_realtime_input(text=prompt_text)


async def _gemini_to_client(websocket: WebSocket, session: Any) -> None:
    """Stream audio, interruptions, transcripts, and tool calls from Gemini to browser."""
    pending_tool_tasks: set[asyncio.Task[None]] = set()

    try:
        while True:
            async for response in session.receive():
                content = getattr(response, "server_content", None)
                if content:
                    if getattr(content, "interrupted", False) is True:
                        await _safe_send_json(websocket, {"type": "clear_audio"})

                    model_turn = getattr(content, "model_turn", None)
                    if model_turn and getattr(model_turn, "parts", None):
                        for part in model_turn.parts:
                            inline_data = getattr(part, "inline_data", None)
                            if inline_data and getattr(inline_data, "data", None):
                                await websocket.send_bytes(inline_data.data)

                    input_tx = getattr(content, "input_transcription", None)
                    if input_tx and getattr(input_tx, "text", None):
                        await _safe_send_json(
                            websocket,
                            {
                                "type": "transcript",
                                "role": "user",
                                "text": input_tx.text,
                            },
                        )

                    output_tx = getattr(content, "output_transcription", None)
                    if output_tx and getattr(output_tx, "text", None):
                        await _safe_send_json(
                            websocket,
                            {
                                "type": "transcript",
                                "role": "assistant",
                                "text": output_tx.text,
                            },
                        )

                tool_call = getattr(response, "tool_call", None)
                if tool_call and getattr(tool_call, "function_calls", None):
                    for call in tool_call.function_calls:
                        task = asyncio.create_task(
                            _execute_tool_call(call, session, websocket)
                        )
                        pending_tool_tasks.add(task)
                        task.add_done_callback(pending_tool_tasks.discard)
    finally:
        for task in list(pending_tool_tasks):
            task.cancel()
        if pending_tool_tasks:
            await asyncio.gather(*pending_tool_tasks, return_exceptions=True)


async def handle_live_websocket(websocket: WebSocket) -> None:
    """Accept a browser WebSocket and bridge it to a Gemini Live API session."""
    await websocket.accept()

    if not GEMINI_API_KEY:
        await _safe_send_json(
            websocket,
            {
                "type": "error",
                "message": "GEMINI_API_KEY is not configured in backend/.env.",
            },
        )
        await websocket.close(code=1008)
        return

    client = genai.Client(
        api_key=GEMINI_API_KEY,
        http_options={"api_version": "v1beta"},
    )
    config = _build_live_config()

    candidate_models = list(
        dict.fromkeys(
            [
                GEMINI_LIVE_MODEL,
                "gemini-3.1-flash-live-preview",
                "gemini-2.5-flash-native-audio-preview-12-2025",
            ]
        )
    )

    try:
        session_cm = None
        active_model = GEMINI_LIVE_MODEL
        last_exc: Exception | None = None

        for idx, model_name in enumerate(candidate_models):
            cm = client.aio.live.connect(model=model_name, config=config)
            try:
                session = await cm.__aenter__()
                session_cm = cm
                active_model = model_name
                break
            except Exception as exc:
                last_exc = exc
                err_text = str(exc)
                if "404" in err_text and idx < len(candidate_models) - 1:
                    logger.warning(
                        "Live model '%s' returned 404; trying fallback model.",
                        model_name,
                    )
                    continue
                raise

        if session_cm is None:
            raise last_exc or RuntimeError("Failed to open Gemini Live session.")

        try:
            logger.info("Gemini Live session opened with model: %s", active_model)
            await _safe_send_json(
                websocket,
                {
                    "type": "session_ready",
                    "model": active_model,
                },
            )

            client_task = asyncio.create_task(_client_to_gemini(websocket, session))
            gemini_task = asyncio.create_task(_gemini_to_client(websocket, session))

            done, pending = await asyncio.wait(
                {client_task, gemini_task},
                return_when=asyncio.FIRST_COMPLETED,
            )

            for task in pending:
                task.cancel()
            await asyncio.gather(*pending, return_exceptions=True)

            for task in done:
                exc = task.exception()
                if exc and not isinstance(exc, WebSocketDisconnect):
                    raise exc
        finally:
            await session_cm.__aexit__(None, None, None)
    except WebSocketDisconnect:
        logger.info("Client WebSocket disconnected")
    except Exception as exc:
        logger.exception("Error in Gemini Live WebSocket bridge")
        await _safe_send_json(
            websocket,
            {"type": "error", "message": f"Live session error: {exc}"},
        )
    finally:
        try:
            await websocket.close()
        except Exception:
            pass
