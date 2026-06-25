from __future__ import annotations

from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=1)
    password: str = Field(min_length=1)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str


class BoardSummary(BaseModel):
    id: str
    name: str


class CardResponse(BaseModel):
    id: str
    title: str
    details: str


class ColumnResponse(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class BoardResponse(BaseModel):
    id: str
    name: str
    columns: list[ColumnResponse]
    cards: dict[str, CardResponse]


class RenameColumnRequest(BaseModel):
    title: str = Field(min_length=1)


class CardCreateRequest(BaseModel):
    title: str = Field(min_length=1)
    details: str = ""


class CardUpdateRequest(BaseModel):
    title: str = Field(min_length=1)
    details: str = ""


class MoveCardRequest(BaseModel):
    cardId: int
    sourceColumnId: Optional[int] = None
    targetColumnId: int
    targetPosition: int = Field(ge=0)


class MessageResponse(BaseModel):
    message: str


class ConversationTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class ChatRequest(BaseModel):
    board_id: int
    message: str = Field(min_length=1)
    conversation_history: list[ConversationTurn] = Field(default_factory=list)


class CreateCardUpdate(BaseModel):
    operation: Literal["create_card"]
    column_id: int
    title: str = Field(min_length=1)
    details: str = ""


class UpdateCardUpdate(BaseModel):
    operation: Literal["update_card"]
    card_id: int
    title: str = Field(min_length=1)
    details: str = ""


class MoveCardUpdate(BaseModel):
    operation: Literal["move_card"]
    card_id: int
    target_column_id: int
    target_position: int = Field(ge=0)


class DeleteCardUpdate(BaseModel):
    operation: Literal["delete_card"]
    card_id: int


class RenameColumnUpdate(BaseModel):
    operation: Literal["rename_column"]
    column_id: int
    title: str = Field(min_length=1)


class ChatResponse(BaseModel):
    message: str
    kanban_updates: list[
        Annotated[
            Union[
                CreateCardUpdate,
                UpdateCardUpdate,
                MoveCardUpdate,
                DeleteCardUpdate,
                RenameColumnUpdate,
            ],
            Field(discriminator="operation"),
        ]
    ] = []


class ErrorResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    detail: str
