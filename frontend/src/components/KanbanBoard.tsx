"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useAuth } from "@/lib/auth";
import {
  createCard,
  deleteCard,
  getBoard,
  listBoards,
  moveCardRequest,
  renameColumn,
  updateCard,
} from "@/lib/api";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { AIChatSidebar } from "@/components/AIChatSidebar";
import { initialData, moveCard, type BoardData, type Column } from "@/lib/kanban";
import { applyKanbanUpdate, type KanbanUpdate } from "@/lib/aiChat";

const findCardColumnId = (columns: Column[], cardId: string) =>
  columns.find((column) => column.cardIds.includes(cardId))?.id;

export const KanbanBoard = () => {
  const { logout, username, token } = useAuth();
  const router = useRouter();
  const [board, setBoard] = useState<BoardData>(() => initialData);
  const [boardId, setBoardId] = useState<string | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const cardsById = useMemo(() => board.cards, [board.cards]);

  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }

    let ignore = false;

    const loadBoard = async () => {
      setIsLoading(true);
      setError("");
      try {
        const boards = await listBoards(token);
        if (boards.length === 0) {
          throw new Error("No board found");
        }
        const nextBoard = await getBoard(boards[0].id, token);
        if (!ignore) {
          setBoardId(nextBoard.id);
          setBoard({ columns: nextBoard.columns, cards: nextBoard.cards });
        }
      } catch {
        if (!ignore) {
          setError("Could not load your board. Please try signing in again.");
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    };

    loadBoard();

    return () => {
      ignore = true;
    };
  }, [token]);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id || !boardId || !token) {
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;
    const previousBoard = board;
    const sourceColumnId = findCardColumnId(previousBoard.columns, activeId);
    const nextColumns = moveCard(previousBoard.columns, activeId, overId);
    const targetColumn = nextColumns.find((column) => column.cardIds.includes(activeId));
    const targetPosition = targetColumn?.cardIds.indexOf(activeId) ?? -1;

    if (!sourceColumnId || !targetColumn || targetPosition < 0) {
      return;
    }

    setBoard((prev) => ({ ...prev, columns: nextColumns }));
    setError("");

    try {
      const nextBoard = await moveCardRequest(
        boardId,
        activeId,
        sourceColumnId,
        targetColumn.id,
        targetPosition,
        token
      );
      setBoard({ columns: nextBoard.columns, cards: nextBoard.cards });
    } catch {
      setBoard(previousBoard);
      setError("Could not move the card. Please try again.");
    }
  };

  const handleRenameColumn = async (columnId: string, title: string) => {
    if (!boardId || !token) {
      return;
    }

    const previousBoard = board;
    setBoard((prev) => ({
      ...prev,
      columns: prev.columns.map((column) =>
        column.id === columnId ? { ...column, title } : column
      ),
    }));
    setError("");

    try {
      await renameColumn(boardId, columnId, title, token);
    } catch {
      setBoard(previousBoard);
      setError("Could not rename the column. Please try again.");
    }
  };

  const handleAddCard = async (columnId: string, title: string, details: string) => {
    if (!boardId || !token) {
      return;
    }

    const id = `pending-${Date.now()}`;
    const previousBoard = board;
    const cardDetails = details || "No details yet.";
    setBoard((prev) => ({
      ...prev,
      cards: {
        ...prev.cards,
        [id]: { id, title, details: cardDetails },
      },
      columns: prev.columns.map((column) =>
        column.id === columnId
          ? { ...column, cardIds: [...column.cardIds, id] }
          : column
      ),
    }));
    setError("");

    try {
      const card = await createCard(boardId, columnId, title, cardDetails, token);
      setBoard((prev) => {
        const { [id]: _pendingCard, ...cards } = prev.cards;
        return {
          ...prev,
          cards: { ...cards, [card.id]: card },
          columns: prev.columns.map((column) =>
            column.id === columnId
              ? {
                  ...column,
                  cardIds: column.cardIds.map((cardId) =>
                    cardId === id ? card.id : cardId
                  ),
                }
              : column
          ),
        };
      });
    } catch {
      setBoard(previousBoard);
      setError("Could not add the card. Please try again.");
    }
  };

  const handleDeleteCard = async (columnId: string, cardId: string) => {
    if (!boardId || !token) {
      return;
    }

    const previousBoard = board;
    setBoard((prev) => ({
      ...prev,
      cards: Object.fromEntries(
        Object.entries(prev.cards).filter(([id]) => id !== cardId)
      ),
      columns: prev.columns.map((column) =>
        column.id === columnId
          ? {
              ...column,
              cardIds: column.cardIds.filter((id) => id !== cardId),
            }
          : column
      ),
    }));
    setError("");

    try {
      await deleteCard(boardId, columnId, cardId, token);
    } catch {
      setBoard(previousBoard);
      setError("Could not delete the card. Please try again.");
    }
  };

  const handleUpdateCard = async (cardId: string, title: string, details: string) => {
    if (!boardId || !token) {
      return;
    }
    const sourceColumn = findCardColumnId(board.columns, cardId);
    if (!sourceColumn) {
      return;
    }
    const previousBoard = board;
    setBoard((prev) => ({
      ...prev,
      cards: {
        ...prev.cards,
        [cardId]: {
          ...prev.cards[cardId],
          title,
          details,
        },
      },
    }));
    setError("");

    try {
      const updated = await updateCard(boardId, sourceColumn, cardId, title, details, token);
      setBoard((prev) => ({
        ...prev,
        cards: { ...prev.cards, [cardId]: updated },
      }));
    } catch {
      setBoard(previousBoard);
      setError("Could not update the card. Please try again.");
      throw new Error("update failed");
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const applyUpdate = async (update: KanbanUpdate) => {
    if (!boardId || !token) return;
    const previousBoard = board;
    const next = applyKanbanUpdate(board, update);
    setBoard(next);

    try {
      if (update.operation === "create_card") {
        const card = await createCard(
          boardId,
          update.column_id,
          update.title,
          update.details,
          token
        );
        // applyKanbanUpdate created a temp local ID; reconcile with the server ID.
        setBoard((prev) => {
          const tempId = Object.keys(prev.cards).find(
            (id) =>
              !previousBoard.cards[id] && prev.cards[id].title === update.title
          );
          if (!tempId || tempId === card.id) return prev;
          const { [tempId]: _t, ...cards } = prev.cards;
          return {
            cards: { ...cards, [card.id]: card },
            columns: prev.columns.map((column) =>
              column.id === update.column_id
                ? {
                    ...column,
                    cardIds: column.cardIds.map((id) => (id === tempId ? card.id : id)),
                  }
                : column
            ),
          };
        });
      } else if (update.operation === "update_card") {
        // TODO: PATCH /api/boards/{b}/columns/{c}/cards/{card} when added.
      } else if (update.operation === "move_card") {
        const sourceColumn = findCardColumnId(previousBoard.columns, update.card_id);
        if (!sourceColumn) return;
        const serverBoard = await moveCardRequest(
          boardId,
          update.card_id,
          sourceColumn,
          update.target_column_id,
          update.target_position,
          token
        );
        setBoard({ columns: serverBoard.columns, cards: serverBoard.cards });
      } else if (update.operation === "delete_card") {
        const sourceColumn = findCardColumnId(previousBoard.columns, update.card_id);
        if (!sourceColumn) return;
        await deleteCard(boardId, sourceColumn, update.card_id, token);
      } else if (update.operation === "rename_column") {
        await renameColumn(boardId, update.column_id, update.title, token);
      }
    } catch (error) {
      setBoard(previousBoard);
      throw error;
    }
  };

  const activeCard = activeCardId ? cardsById[activeCardId] : null;

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[520px] w-[520px] translate-x-1/4 translate-y-1/4 rounded-full bg-[radial-gradient(circle,_rgba(117,57,145,0.18)_0%,_rgba(117,57,145,0.05)_55%,_transparent_75%)]" />

      <main className="relative mx-auto flex min-h-screen max-w-[1500px] flex-col gap-10 px-6 pb-16 pt-12">
        <header className="flex flex-col gap-6 rounded-[32px] border border-[var(--stroke)] bg-white/80 p-8 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--gray-text)]">
                Single Board Kanban
              </p>
              <h1 className="mt-3 font-display text-4xl font-semibold text-[var(--navy-dark)]">
                Kanban Studio
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
                Keep momentum visible. Rename columns, drag cards between stages,
                and capture quick notes without getting buried in settings.
              </p>
            </div>
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-5 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
                  Focus
                </p>
                <p className="mt-2 text-lg font-semibold text-[var(--primary-blue)]">
                  One board. Five columns. Zero clutter.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--gray-text)]">
                  Signed in as{" "}
                  <span className="font-semibold text-[var(--navy-dark)]">
                    {username}
                  </span>
                </span>
                <button
                  onClick={handleLogout}
                  className="rounded-full border border-[var(--stroke)] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--gray-text)] transition hover:border-[var(--secondary-purple)] hover:text-[var(--secondary-purple)]"
                  aria-label="Sign out"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {board.columns.map((column) => (
              <div
                key={column.id}
                className="flex items-center gap-2 rounded-full border border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--navy-dark)]"
              >
                <span className="h-2 w-2 rounded-full bg-[var(--accent-yellow)]" />
                {column.title}
              </div>
            ))}
          </div>
        </header>

        {(isLoading || error) && (
          <div className="rounded-2xl border border-[var(--stroke)] bg-white px-5 py-4 text-sm font-medium text-[var(--navy-dark)] shadow-[var(--shadow)]">
            {isLoading ? "Loading board..." : error}
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section className="grid gap-6 lg:grid-cols-5">
            {board.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                cards={column.cardIds.map((cardId) => board.cards[cardId])}
                onRename={handleRenameColumn}
                onAddCard={handleAddCard}
                onDeleteCard={handleDeleteCard}
                onUpdateCard={handleUpdateCard}
              />
            ))}
          </section>
          <DragOverlay>
            {activeCard ? (
              <div className="w-[260px]">
                <KanbanCardPreview card={activeCard} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
        {boardId && token && (
          <AIChatSidebar
            boardId={boardId}
            token={token}
            onApplyUpdate={applyUpdate}
          />
        )}
      </main>
    </div>
  );
};
