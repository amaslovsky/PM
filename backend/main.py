from contextlib import asynccontextmanager
import json
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
import openai
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload, sessionmaker

from backend.app.ai import chat_stream
from backend.app.auth import AUTH_PASSWORD, AUTH_USERNAME, create_access_token, get_current_user
from backend.app.database import SessionLocal, create_tables, get_db
from backend.app.models import Board, Card, Column, User, utc_now
from backend.app.schemas import (
    BoardResponse,
    BoardSummary,
    CardCreateRequest,
    CardResponse,
    CardUpdateRequest,
    ChatRequest,
    ColumnResponse,
    LoginRequest,
    LoginResponse,
    MessageResponse,
    MoveCardRequest,
    RenameColumnRequest,
)
from backend.app.seed import seed_database

load_dotenv()


def serialize_board(board: Board) -> BoardResponse:
    cards: dict[str, CardResponse] = {}
    columns: list[ColumnResponse] = []

    for column in sorted(board.columns, key=lambda item: item.position):
        ordered_cards = sorted(column.cards, key=lambda item: item.position)
        card_ids = [str(card.id) for card in ordered_cards]
        columns.append(ColumnResponse(id=str(column.id), title=column.title, cardIds=card_ids))

        for card in ordered_cards:
            cards[str(card.id)] = CardResponse(
                id=str(card.id),
                title=card.title,
                details=card.details,
            )

    return BoardResponse(id=str(board.id), name=board.name, columns=columns, cards=cards)


def require_non_empty(value: str, field_name: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"{field_name} is required")
    return trimmed


def get_user_board(db: Session, user: User, board_id: int) -> Board:
    board = db.scalar(
        select(Board)
        .where(Board.id == board_id, Board.user_id == user.id)
        .options(selectinload(Board.columns).selectinload(Column.cards))
    )
    if not board:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Board not found")
    return board


def get_board_column(board: Board, column_id: int) -> Column:
    column = next((item for item in board.columns if item.id == column_id), None)
    if not column:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Column not found")
    return column


def get_column_card(column: Column, card_id: int) -> Card:
    card = next((item for item in column.cards if item.id == card_id), None)
    if not card:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card not found")
    return card


def renumber_cards(db: Session, columns: list[Column]) -> None:
    for column in columns:
        for offset, card in enumerate(column.cards):
            card.position = 100000 + offset
    db.flush()

    for column in columns:
        for position, card in enumerate(column.cards):
            card.position = position


def create_app(session_factory: sessionmaker[Session] = SessionLocal) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        create_tables(session_factory)
        seed_database(session_factory)
        yield

    app = FastAPI(title="Kanban Studio API", lifespan=lifespan)

    def get_app_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = get_app_db

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_request, exc: RequestValidationError):
        return JSONResponse(status_code=status.HTTP_400_BAD_REQUEST, content={"detail": exc.errors()})

    frontend_static = Path(__file__).parent.parent / "frontend" / "out" / "_next" / "static"
    if frontend_static.exists():
        app.mount("/_next/static", StaticFiles(directory=frontend_static), name="static")

    @app.get("/", response_class=FileResponse)
    async def serve_home():
        frontend_out = Path(__file__).parent.parent / "frontend" / "out"
        index_path = frontend_out / "index.html"

        if index_path.exists():
            return FileResponse(index_path, media_type="text/html")

        return HTMLResponse("""
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Kanban Studio - Building</title>
            <style>
                body {
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    background: linear-gradient(135deg, #032147 0%, #209dd7 100%);
                    min-height: 100vh;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .container {
                    background: white;
                    border-radius: 16px;
                    padding: 48px;
                    text-align: center;
                }
                h1 { color: #032147; }
                p { color: #888888; }
            </style>
        </head>
        <body>
            <div class="container">
                <h1>Kanban Studio</h1>
                <p>Frontend is building. Please refresh in a moment.</p>
            </div>
        </body>
        </html>
        """)

    @app.get("/api/health")
    async def health_check():
        return {
            "status": "healthy",
            "service": "Kanban Studio API",
            "version": "0.1.0",
        }

    @app.post("/api/auth/login", response_model=LoginResponse)
    async def login(payload: LoginRequest):
        username = payload.username.strip()
        if username != AUTH_USERNAME or payload.password != AUTH_PASSWORD:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

        return LoginResponse(access_token=create_access_token(username), username=username)

    @app.post("/api/auth/logout", response_model=MessageResponse)
    async def logout(_user: User = Depends(get_current_user)):
        return MessageResponse(message="Logged out")

    @app.get("/api/boards", response_model=list[BoardSummary])
    async def list_boards(
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        boards = db.scalars(select(Board).where(Board.user_id == user.id).order_by(Board.id)).all()
        return [BoardSummary(id=str(board.id), name=board.name) for board in boards]

    @app.get("/api/boards/{board_id}", response_model=BoardResponse)
    async def get_board(
        board_id: int,
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        return serialize_board(get_user_board(db, user, board_id))

    @app.put("/api/boards/{board_id}/columns/{column_id}", response_model=ColumnResponse)
    async def rename_column(
        board_id: int,
        column_id: int,
        payload: RenameColumnRequest,
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        title = require_non_empty(payload.title, "Column title")
        board = get_user_board(db, user, board_id)
        column = get_board_column(board, column_id)
        column.title = title
        board.updated_at = utc_now()
        db.commit()
        db.refresh(column)
        return ColumnResponse(id=str(column.id), title=column.title, cardIds=[str(card.id) for card in column.cards])

    @app.post("/api/boards/{board_id}/columns/{column_id}/cards", response_model=CardResponse)
    async def create_card(
        board_id: int,
        column_id: int,
        payload: CardCreateRequest,
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        title = require_non_empty(payload.title, "Card title")
        board = get_user_board(db, user, board_id)
        column = get_board_column(board, column_id)
        card = Card(
            column=column,
            title=title,
            details=payload.details.strip(),
            position=len(column.cards),
            created_at=utc_now(),
            updated_at=utc_now(),
        )
        board.updated_at = utc_now()
        db.add(card)
        db.commit()
        db.refresh(card)
        return CardResponse(id=str(card.id), title=card.title, details=card.details)

    @app.put("/api/boards/{board_id}/columns/{column_id}/cards/{card_id}", response_model=CardResponse)
    async def update_card(
        board_id: int,
        column_id: int,
        card_id: int,
        payload: CardUpdateRequest,
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        title = require_non_empty(payload.title, "Card title")
        board = get_user_board(db, user, board_id)
        column = get_board_column(board, column_id)
        card = get_column_card(column, card_id)
        card.title = title
        card.details = payload.details.strip()
        card.updated_at = utc_now()
        board.updated_at = utc_now()
        db.commit()
        db.refresh(card)
        return CardResponse(id=str(card.id), title=card.title, details=card.details)

    @app.delete("/api/boards/{board_id}/columns/{column_id}/cards/{card_id}", response_model=MessageResponse)
    async def delete_card(
        board_id: int,
        column_id: int,
        card_id: int,
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        board = get_user_board(db, user, board_id)
        column = get_board_column(board, column_id)
        card = get_column_card(column, card_id)
        column.cards.remove(card)
        db.delete(card)
        db.flush()
        renumber_cards(db, [column])
        board.updated_at = utc_now()
        db.commit()
        return MessageResponse(message="Card deleted")

    @app.post("/api/boards/{board_id}/cards/move", response_model=BoardResponse)
    async def move_card(
        board_id: int,
        payload: MoveCardRequest,
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        board = get_user_board(db, user, board_id)
        target_column = get_board_column(board, payload.targetColumnId)
        card = next((item for column in board.columns for item in column.cards if item.id == payload.cardId), None)
        if not card:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card not found")

        source_column = get_board_column(board, card.column_id)
        if payload.sourceColumnId is not None and payload.sourceColumnId != source_column.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Source column does not match card")

        source_column.cards = [item for item in source_column.cards if item.id != card.id]
        insert_position = min(payload.targetPosition, len(target_column.cards))
        target_column.cards.insert(insert_position, card)
        card.column = target_column
        card.updated_at = utc_now()
        board.updated_at = utc_now()

        affected_columns = [source_column] if source_column.id == target_column.id else [source_column, target_column]
        renumber_cards(db, affected_columns)
        db.commit()
        db.refresh(board)
        return serialize_board(get_user_board(db, user, board_id))

    @app.post("/api/ai/chat")
    async def ai_chat_endpoint(
        payload: ChatRequest,
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        """Stream the AI reply as Server-Sent Events.

        Each event is one JSON object on a `data:` line. Event types:
            - {"type": "delta", "text": "..."}  — incremental reply text
            - {"type": "updates", "kanban_updates": [...], "message": "..."}
                                            — terminal: final parsed reply
            - {"type": "error", "message": "..."} — terminal: failure
        After the terminal event the server closes the connection.
        """
        board = get_user_board(db, user, payload.board_id)

        async def event_source():
            try:
                async for event in chat_stream(board, payload.conversation_history, payload.message):
                    yield f"data: {json.dumps(event)}\n\n"
            except openai.AuthenticationError:
                yield f"data: {json.dumps({'type': 'error', 'message': 'Invalid OpenRouter API key'})}\n\n"
            except openai.RateLimitError:
                yield f"data: {json.dumps({'type': 'error', 'message': 'OpenRouter rate limit reached'})}\n\n"
            except openai.APITimeoutError:
                yield f"data: {json.dumps({'type': 'error', 'message': 'OpenRouter request timed out'})}\n\n"
            except openai.APIStatusError as exc:
                yield f"data: {json.dumps({'type': 'error', 'message': f'OpenRouter returned an error: {exc.status_code}'})}\n\n"
            except openai.APIError as exc:
                yield f"data: {json.dumps({'type': 'error', 'message': f'OpenRouter request failed: {exc}'})}\n\n"

        return StreamingResponse(
            event_source(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
