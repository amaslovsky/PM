"""OpenRouter client for the AI chat endpoint.

The OpenAI Python SDK is OpenAI-API-compatible, so pointing it at OpenRouter's
base URL with an OpenRouter key works as-is. The client is lazy-initialised so
`import backend.app.ai` succeeds without OPENROUTER_API_KEY in the environment
(only the first chat call needs the key).
"""
from __future__ import annotations

import json
import os
from collections.abc import AsyncIterator
from typing import Any

from openai import OpenAI

from backend.app.models import Board
from backend.app.schemas import ChatResponse, ConversationTurn

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "openai/gpt-oss-120b:free"
DEFAULT_TIMEOUT = 30.0

TOOL_NAME = "apply_kanban_updates"

# Tool schema for the AI. The model MUST call this function with the user's
# reply text and any board changes the user requested. Using the OpenAI tool-
# calling API (instead of free-form JSON mode) means the SDK validates the
# arguments against this JSON Schema before the response reaches us, so the
# model cannot invent its own field names like `action` or `card_name`.
TOOL_SCHEMA: dict[str, Any] = {
    "type": "function",
    "function": {
        "name": TOOL_NAME,
        "description": (
            "Reply to the user's message about their Kanban board and propose "
            "any board changes as structured updates."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "message": {
                    "type": "string",
                    "description": "The reply text shown to the user.",
                },
                "updates": {
                    "type": "array",
                    "description": (
                        "Zero or more board changes to apply. Empty if the "
                        "user is just chatting."
                    ),
                    "items": {
                        "oneOf": [
                            {
                                "type": "object",
                                "properties": {
                                    "operation": {"type": "string", "enum": ["create_card"]},
                                    "column_id": {"type": "string"},
                                    "title": {"type": "string"},
                                    "details": {"type": "string"},
                                },
                                "required": ["operation", "column_id", "title"],
                                "additionalProperties": False,
                            },
                            {
                                "type": "object",
                                "properties": {
                                    "operation": {"type": "string", "enum": ["update_card"]},
                                    "card_id": {"type": "string"},
                                    "title": {"type": "string"},
                                    "details": {"type": "string"},
                                },
                                "required": ["operation", "card_id", "title", "details"],
                                "additionalProperties": False,
                            },
                            {
                                "type": "object",
                                "properties": {
                                    "operation": {"type": "string", "enum": ["move_card"]},
                                    "card_id": {"type": "string"},
                                    "target_column_id": {"type": "string"},
                                    "target_position": {"type": "integer", "minimum": 0},
                                },
                                "required": ["operation", "card_id", "target_column_id", "target_position"],
                                "additionalProperties": False,
                            },
                            {
                                "type": "object",
                                "properties": {
                                    "operation": {"type": "string", "enum": ["delete_card"]},
                                    "card_id": {"type": "string"},
                                },
                                "required": ["operation", "card_id"],
                                "additionalProperties": False,
                            },
                            {
                                "type": "object",
                                "properties": {
                                    "operation": {"type": "string", "enum": ["rename_column"]},
                                    "column_id": {"type": "string"},
                                    "title": {"type": "string"},
                                },
                                "required": ["operation", "column_id", "title"],
                                "additionalProperties": False,
                            },
                        ],
                    },
                },
            },
            "required": ["message"],
            "additionalProperties": False,
        },
    },
}

SYSTEM_PROMPT = """You are an AI assistant for a Kanban board app. You can see the user's full board state as JSON below.

When the user asks you to change the board, call the `apply_kanban_updates` function with:
- `message`: a short, friendly reply describing what you did
- `updates`: an array of board changes (empty if the user is just chatting)

IDs in the board state are strings — use them exactly as shown. The 5 supported update operations are:
- create_card: { operation: "create_card", column_id: "<str>", title: "<str>", details: "<str optional>" }
- update_card: { operation: "update_card", card_id: "<str>", title: "<str>", details: "<str>" }
- move_card: { operation: "move_card", card_id: "<str>", target_column_id: "<str>", target_position": <int> }
- delete_card: { operation: "delete_card", card_id: "<str>" }
- rename_column: { operation: "rename_column", column_id: "<str>", title: "<str>" }

Always call the function — never reply with plain text alone."""

_client: OpenAI | None = None


def get_ai_client() -> OpenAI:
    global _client
    if _client is None:
        _client = OpenAI(
            api_key=os.getenv("OPENROUTER_API_KEY", ""),
            base_url=OPENROUTER_BASE_URL,
            timeout=DEFAULT_TIMEOUT,
        )
    return _client


def chat(prompt: str, *, model: str = DEFAULT_MODEL, timeout: float = DEFAULT_TIMEOUT) -> str:
    client = get_ai_client()
    response = client.chat.completions.create(
        model=model,
        messages=[{"role": "user", "content": prompt}],
        timeout=timeout,
    )
    return response.choices[0].message.content or ""


def _serialize_board_for_prompt(board: Board) -> dict[str, Any]:
    """Lightweight serialization matching the API wire format for prompt injection."""
    columns = []
    for column in sorted(board.columns, key=lambda c: c.position):
        cards = sorted(column.cards, key=lambda c: c.position)
        columns.append({
            "id": str(column.id),
            "title": column.title,
            "cardIds": [str(c.id) for c in cards],
        })
    cards_map: dict[str, dict[str, Any]] = {}
    for column in sorted(board.columns, key=lambda c: c.position):
        for card in sorted(column.cards, key=lambda c: c.position):
            cards_map[str(card.id)] = {"id": str(card.id), "title": card.title, "details": card.details}
    return {"id": str(board.id), "name": board.name, "columns": columns, "cards": cards_map}


def build_messages(
    board: Board,
    history: list[ConversationTurn],
    user_message: str,
) -> list[dict[str, str]]:
    """Build the OpenAI-compatible messages array for a chat-with-context call.

    The board state is passed as JSON in the system prompt. History is appended
    as alternating user/assistant turns. The latest user message is last.
    """
    board_json = json.dumps(_serialize_board_for_prompt(board), indent=2)
    system_content = (
        f"{SYSTEM_PROMPT}\n\n"
        f"Current board state:\n```json\n{board_json}\n```"
    )
    messages: list[dict[str, str]] = [{"role": "system", "content": system_content}]
    for turn in history:
        messages.append({"role": turn.role, "content": turn.content})
    messages.append({"role": "user", "content": user_message})
    return messages


def parse_chat_response(raw: str) -> ChatResponse:
    """Parse the model's JSON output into a ChatResponse, validating updates.

    Accepts the `{message, kanban_updates}` shape used by our schema, OR the
    `{message, updates}` shape returned by the `apply_kanban_updates` tool
    call. Raises pydantic.ValidationError on malformed JSON or invalid
    kanban_updates.
    """
    data = json.loads(raw)
    if "kanban_updates" not in data and "updates" in data:
        data["kanban_updates"] = data.pop("updates")
    return ChatResponse.model_validate(data)


def chat_with_context(
    board: Board,
    history: list[ConversationTurn],
    user_message: str,
    *,
    model: str = DEFAULT_MODEL,
    timeout: float = DEFAULT_TIMEOUT,
) -> ChatResponse:
    """Send the prompt with board context + history; return a parsed ChatResponse.

    Uses the OpenAI tool-calling API: the model is forced to call a single
    `apply_kanban_updates` function whose arguments are validated against a
    JSON Schema before reaching us. This is more reliable than free-form JSON
    mode because the model cannot invent field names like `action` or
    `card_name`.
    """
    client = get_ai_client()
    response = client.chat.completions.create(
        model=model,
        messages=build_messages(board, history, user_message),
        tools=[TOOL_SCHEMA],
        tool_choice={"type": "function", "function": {"name": TOOL_NAME}},
        timeout=timeout,
    )
    message = response.choices[0].message
    tool_calls = message.tool_calls or []
    matching = [call for call in tool_calls if call.function.name == TOOL_NAME]
    if not matching:
        # The model refused to call the tool. Fall back to parsing the plain
        # content (may be empty / non-JSON; parse_chat_response will raise).
        return parse_chat_response(message.content or '{"message": ""}')
    return parse_chat_response(matching[0].function.arguments)


async def chat_stream(
    board: Board,
    history: list[ConversationTurn],
    user_message: str,
    *,
    model: str = DEFAULT_MODEL,
    timeout: float = DEFAULT_TIMEOUT,
) -> AsyncIterator[dict[str, Any]]:
    """Stream a chat completion as a sequence of typed events.

    Yields:
        - {"type": "delta", "text": "..."} for each piece of the assistant's
          `message` field as the model streams it (chatty replies only).
        - {"type": "updates", "kanban_updates": [...]} exactly once at the end
          with the parsed kanban_updates from the tool call.
        - {"type": "error", "message": "..."} on parse failure.

    The OpenAI Python SDK is sync, so the blocking stream iterator is drained
    on a worker thread and the events are forwarded to the async caller. This
    keeps the FastAPI event loop free while still yielding chunks as they
    arrive.
    """
    import asyncio

    def _consume() -> list[dict[str, Any]]:
        events: list[dict[str, Any]] = []
        client = get_ai_client()
        stream = client.chat.completions.create(
            model=model,
            messages=build_messages(board, history, user_message),
            tools=[TOOL_SCHEMA],
            tool_choice={"type": "function", "function": {"name": TOOL_NAME}},
            timeout=timeout,
            stream=True,
        )

        # Accumulate per-tool-call deltas by index; the model emits the
        # function name on the first chunk for that index and arguments on
        # subsequent chunks. We collect the full arguments string per tool,
        # then parse the first matching call when the stream ends.
        tool_args: dict[int, str] = {}
        tool_names: dict[int, str] = {}

        for chunk in stream:
            if not chunk.choices:
                continue
            choice = chunk.choices[0]
            delta = choice.delta
            # Stream the assistant message text chunk-by-chunk. For tool-calling
            # models the delta content is usually empty (they emit args instead),
            # so most chatty replies will not produce deltas; that's expected.
            if delta and delta.content:
                events.append({"type": "delta", "text": delta.content})
            if delta and delta.tool_calls:
                for tool_call in delta.tool_calls:
                    idx = tool_call.index
                    if tool_call.function.name:
                        tool_names[idx] = tool_call.function.name
                    if tool_call.function.arguments:
                        tool_args[idx] = tool_args.get(idx, "") + tool_call.function.arguments

        # Find the first tool call matching our tool name; ignore others.
        for idx, name in tool_names.items():
            if name == TOOL_NAME:
                raw = tool_args.get(idx, "")
                try:
                    parsed = parse_chat_response(raw)
                except (json.JSONDecodeError, ValueError) as exc:
                    events.append({"type": "error", "message": f"AI returned malformed response: {exc}"})
                else:
                    events.append(
                        {
                            "type": "updates",
                            "kanban_updates": [u.model_dump() for u in parsed.kanban_updates],
                            "message": parsed.message,
                        }
                    )
                return events

        # No tool call found. If we collected any plain-text deltas they were
        # already yielded; if not, treat as an empty success.
        events.append({"type": "updates", "kanban_updates": [], "message": ""})
        return events

    events = await asyncio.to_thread(_consume)
    for event in events:
        yield event
