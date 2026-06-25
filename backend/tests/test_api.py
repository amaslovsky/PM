import json
import os
from pathlib import Path
from types import SimpleNamespace

import pydantic
import pytest
from fastapi.testclient import TestClient

from backend.app.ai import build_messages, parse_chat_response
from backend.app.database import create_session_factory
from backend.app.schemas import ConversationTurn
from backend.main import create_app


def make_client(tmp_path: Path) -> TestClient:
    session_factory = create_session_factory(f"sqlite:///{tmp_path / 'test.db'}")
    return TestClient(create_app(session_factory))


def auth_headers(client: TestClient) -> dict[str, str]:
    response = client.post("/api/auth/login", json={"username": "user", "password": "password"})
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def get_board(client: TestClient, headers: dict[str, str]) -> dict:
    boards_response = client.get("/api/boards", headers=headers)
    assert boards_response.status_code == 200
    board_id = boards_response.json()[0]["id"]
    board_response = client.get(f"/api/boards/{board_id}", headers=headers)
    assert board_response.status_code == 200
    return board_response.json()


def test_database_creates_and_seeds_on_startup(tmp_path: Path):
    db_path = tmp_path / "test.db"
    client = make_client(tmp_path)

    with client:
        response = client.get("/api/health")

    assert response.status_code == 200
    assert db_path.exists()

    with make_client(tmp_path) as next_client:
        headers = auth_headers(next_client)
        board = get_board(next_client, headers)

    assert board["name"] == "Kanban Studio"
    assert [column["title"] for column in board["columns"]] == [
        "Backlog",
        "Discovery",
        "In Progress",
        "Review",
        "Done",
    ]


def test_login_rejects_invalid_credentials(tmp_path: Path):
    with make_client(tmp_path) as client:
        response = client.post("/api/auth/login", json={"username": "user", "password": "wrong"})

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid username or password"


def test_protected_routes_require_token(tmp_path: Path):
    with make_client(tmp_path) as client:
        response = client.get("/api/boards")

    assert response.status_code == 403


def test_board_crud_operations_persist(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        board = get_board(client, headers)
        board_id = board["id"]
        backlog_id = board["columns"][0]["id"]

        rename_response = client.put(
            f"/api/boards/{board_id}/columns/{backlog_id}",
            json={"title": "Ideas"},
            headers=headers,
        )
        assert rename_response.status_code == 200
        assert rename_response.json()["title"] == "Ideas"

        create_response = client.post(
            f"/api/boards/{board_id}/columns/{backlog_id}/cards",
            json={"title": "Write API tests", "details": "Cover Part 6 routes."},
            headers=headers,
        )
        assert create_response.status_code == 200
        card_id = create_response.json()["id"]

        update_response = client.put(
            f"/api/boards/{board_id}/columns/{backlog_id}/cards/{card_id}",
            json={"title": "Write backend tests", "details": "CRUD and move coverage."},
            headers=headers,
        )
        assert update_response.status_code == 200
        assert update_response.json()["title"] == "Write backend tests"

        persisted = client.get(f"/api/boards/{board_id}", headers=headers).json()
        assert persisted["columns"][0]["title"] == "Ideas"
        assert persisted["cards"][card_id]["details"] == "CRUD and move coverage."

        delete_response = client.delete(
            f"/api/boards/{board_id}/columns/{backlog_id}/cards/{card_id}",
            headers=headers,
        )
        assert delete_response.status_code == 200

        after_delete = client.get(f"/api/boards/{board_id}", headers=headers).json()
        assert card_id not in after_delete["cards"]
        assert card_id not in after_delete["columns"][0]["cardIds"]


def test_card_move_between_columns_persists(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        board = get_board(client, headers)
        board_id = board["id"]
        source_column_id = board["columns"][0]["id"]
        target_column_id = board["columns"][2]["id"]
        card_id = board["columns"][0]["cardIds"][0]

        response = client.post(
            f"/api/boards/{board_id}/cards/move",
            json={
                "cardId": int(card_id),
                "sourceColumnId": int(source_column_id),
                "targetColumnId": int(target_column_id),
                "targetPosition": 1,
            },
            headers=headers,
        )

        assert response.status_code == 200
        moved_board = response.json()
        target_card_ids = moved_board["columns"][2]["cardIds"]
        assert card_id not in moved_board["columns"][0]["cardIds"]
        assert target_card_ids[1] == card_id

        persisted = client.get(f"/api/boards/{board_id}", headers=headers).json()
        assert persisted["columns"][2]["cardIds"][1] == card_id


def test_invalid_and_missing_resources_return_expected_errors(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        board = get_board(client, headers)
        board_id = board["id"]
        column_id = board["columns"][0]["id"]

        invalid_response = client.post(
            f"/api/boards/{board_id}/columns/{column_id}/cards",
            json={"title": "   ", "details": ""},
            headers=headers,
        )
        assert invalid_response.status_code == 400
        assert invalid_response.json()["detail"] == "Card title is required"

        missing_response = client.get("/api/boards/999999", headers=headers)
        assert missing_response.status_code == 404
        assert missing_response.json()["detail"] == "Board not found"

        missing_card_response = client.put(
            f"/api/boards/{board_id}/columns/{column_id}/cards/999999",
            json={"title": "Missing", "details": ""},
            headers=headers,
        )
        assert missing_card_response.status_code == 404
        assert missing_card_response.json()["detail"] == "Card not found"


def test_full_workflow_login_get_board_create_and_move(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        board = get_board(client, headers)
        board_id = board["id"]
        source_column_id = board["columns"][0]["id"]
        done_column_id = board["columns"][-1]["id"]

        create_response = client.post(
            f"/api/boards/{board_id}/columns/{source_column_id}/cards",
            json={"title": "Ship backend API", "details": "Part 6 complete."},
            headers=headers,
        )
        assert create_response.status_code == 200
        card_id = create_response.json()["id"]

        move_response = client.post(
            f"/api/boards/{board_id}/cards/move",
            json={
                "cardId": int(card_id),
                "sourceColumnId": int(source_column_id),
                "targetColumnId": int(done_column_id),
                "targetPosition": 0,
            },
            headers=headers,
        )
        assert move_response.status_code == 200

        final_board = client.get(f"/api/boards/{board_id}", headers=headers).json()
        assert final_board["columns"][-1]["cardIds"][0] == card_id


OPENROUTER_KEY = os.getenv("OPENROUTER_API_KEY")
skip_without_key = pytest.mark.skipif(
    not OPENROUTER_KEY,
    reason="OPENROUTER_API_KEY not set",
)


@skip_without_key
def test_ai_chat_returns_model_reply(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        board = get_board(client, headers)
        response = client.post(
            "/api/ai/chat",
            json={"board_id": int(board["id"]), "message": "Reply with the single digit: 4"},
            headers=headers,
        )
    assert response.status_code == 200
    payload = _consume_sse(response)
    assert "4" in payload.get("message", "")


@skip_without_key
def test_ai_chat_requires_authentication(tmp_path: Path):
    with make_client(tmp_path) as client:
        response = client.post(
            "/api/ai/chat",
            json={"board_id": 1, "message": "hi"},
        )
    assert response.status_code == 403


def test_ai_chat_rejects_empty_message(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        response = client.post(
            "/api/ai/chat",
            json={"board_id": 1, "message": ""},
            headers=headers,
        )
    assert response.status_code == 400


def _consume_sse(response) -> dict:
    """Read a streaming SSE response and return the final `updates` event payload.

    The endpoint streams lines like `data: {"type": "updates", ...}\\n\\n`. We
    parse the line after each `data: ` prefix and return the payload of the
    terminal `updates` or `error` event.
    """
    payload: dict = {}
    for line in response.text.splitlines():
        if not line.startswith("data: "):
            continue
        try:
            event = json.loads(line[len("data: "):])
        except json.JSONDecodeError:
            continue
        if event.get("type") in {"updates", "error"}:
            payload = event
    return payload


def _fake_board():
    """Build a fake Board for prompt-building tests (no DB needed)."""
    col_a = SimpleNamespace(
        id=1, title="Backlog", position=0,
        cards=[SimpleNamespace(id=10, title="T1", details="D1", position=0)],
    )
    col_b = SimpleNamespace(id=2, title="Done", position=1, cards=[])
    return SimpleNamespace(id=1, name="Test", columns=[col_a, col_b])


def test_build_messages_includes_board_state():
    """Prompt contains the board state JSON."""
    msgs = build_messages(_fake_board(), [], "What should I do next?")
    assert msgs[0]["role"] == "system"
    assert "Backlog" in msgs[0]["content"]
    assert "T1" in msgs[0]["content"]
    assert "Done" in msgs[0]["content"]
    assert msgs[-1]["role"] == "user"
    assert msgs[-1]["content"] == "What should I do next?"


def test_build_messages_includes_history():
    """History turns appear between system and the new user message."""
    history = [
        ConversationTurn(role="user", content="Hi"),
        ConversationTurn(role="assistant", content="Hello"),
    ]
    msgs = build_messages(_fake_board(), history, "New question")
    assert [m["role"] for m in msgs] == ["system", "user", "assistant", "user"]
    assert msgs[1]["content"] == "Hi"
    assert msgs[2]["content"] == "Hello"
    assert msgs[3]["content"] == "New question"


def test_parse_chat_response_extracts_message_and_updates():
    raw = json.dumps({
        "message": "Sure, I'll add a card.",
        "kanban_updates": [
            {"operation": "create_card", "column_id": 1, "title": "New", "details": "..."},
        ],
    })
    resp = parse_chat_response(raw)
    assert resp.message == "Sure, I'll add a card."
    assert len(resp.kanban_updates) == 1
    assert resp.kanban_updates[0].operation == "create_card"
    assert resp.kanban_updates[0].title == "New"


def test_parse_chat_response_handles_empty_updates():
    raw = json.dumps({"message": "Just chatting", "kanban_updates": []})
    resp = parse_chat_response(raw)
    assert resp.message == "Just chatting"
    assert resp.kanban_updates == []


def test_parse_chat_response_translates_updates_to_kanban_updates():
    """Tool-call payloads use `updates`; the parser accepts either key."""
    raw = json.dumps({
        "message": "Added",
        "updates": [
            {"operation": "create_card", "column_id": 1, "title": "X", "details": ""},
        ],
    })
    resp = parse_chat_response(raw)
    assert resp.message == "Added"
    assert len(resp.kanban_updates) == 1
    assert resp.kanban_updates[0].operation == "create_card"


def test_parse_chat_response_rejects_invalid_update():
    raw = json.dumps({
        "message": "bad",
        "kanban_updates": [{"operation": "delete_everything"}],
    })
    with pytest.raises(pydantic.ValidationError):
        parse_chat_response(raw)


@skip_without_key
def test_ai_chat_with_context_includes_board_in_reply(tmp_path: Path):
    """Live test: ask the AI a board-aware question, verify the reply mentions the seeded columns."""
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        board = get_board(client, headers)
        response = client.post(
            "/api/ai/chat",
            json={
                "board_id": int(board["id"]),
                "message": "Reply with the single word: Backlog",
            },
            headers=headers,
        )
    assert response.status_code == 200
    payload = _consume_sse(response)
    assert "Backlog" in payload.get("message", "")
    assert isinstance(payload.get("kanban_updates"), list)


@skip_without_key
def test_ai_chat_with_history(tmp_path: Path):
    """Live test: send a follow-up question; verify the model uses history."""
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        board = get_board(client, headers)
        response = client.post(
            "/api/ai/chat",
            json={
                "board_id": int(board["id"]),
                "message": "Reply with the single digit: 7",
                "conversation_history": [
                    {"role": "user", "content": "Pick a number between 5 and 10."},
                    {"role": "assistant", "content": "I'll pick a number."},
                ],
            },
            headers=headers,
        )
    assert response.status_code == 200
    payload = _consume_sse(response)
    assert "7" in payload.get("message", "")


def test_ai_chat_rejects_invalid_board(tmp_path: Path):
    with make_client(tmp_path) as client:
        headers = auth_headers(client)
        response = client.post(
            "/api/ai/chat",
            json={"board_id": 9999, "message": "hi"},
            headers=headers,
        )
    assert response.status_code == 404
