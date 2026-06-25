import type { BoardData, Card, Column } from "@/lib/kanban";
import { createId } from "@/lib/kanban";

export type ConversationTurn = {
  role: "user" | "assistant";
  content: string;
};

export type KanbanUpdate =
  | { operation: "create_card"; column_id: string; title: string; details: string }
  | { operation: "update_card"; card_id: string; title: string; details: string }
  | { operation: "move_card"; card_id: string; target_column_id: string; target_position: number }
  | { operation: "delete_card"; card_id: string }
  | { operation: "rename_column"; column_id: string; title: string };

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  updates?: KanbanUpdate[];
  isError?: boolean;
};

const insertCard = (column: Column, cardId: string, position: number): Column => {
  const nextCardIds = column.cardIds.filter((id) => id !== cardId);
  const insertAt = Math.min(Math.max(position, 0), nextCardIds.length);
  nextCardIds.splice(insertAt, 0, cardId);
  return { ...column, cardIds: nextCardIds };
};

const removeCardFromColumns = (columns: Column[], cardId: string): Column[] =>
  columns.map((column) => ({
    ...column,
    cardIds: column.cardIds.filter((id) => id !== cardId),
  }));

export const applyKanbanUpdate = (
  board: BoardData,
  update: KanbanUpdate
): BoardData => {
  switch (update.operation) {
    case "create_card": {
      const target = board.columns.find((column) => column.id === update.column_id);
      if (!target) return board;
      const cardId = createId("card");
      const card: Card = { id: cardId, title: update.title, details: update.details };
      return {
        cards: { ...board.cards, [cardId]: card },
        columns: board.columns.map((column) =>
          column.id === update.column_id
            ? { ...column, cardIds: [...column.cardIds, cardId] }
            : column
        ),
      };
    }
    case "update_card": {
      const existing = board.cards[update.card_id];
      if (!existing) return board;
      return {
        ...board,
        cards: {
          ...board.cards,
          [update.card_id]: { ...existing, title: update.title, details: update.details },
        },
      };
    }
    case "move_card": {
      if (!board.cards[update.card_id]) return board;
      const target = board.columns.find((column) => column.id === update.target_column_id);
      if (!target) return board;
      const without = removeCardFromColumns(board.columns, update.card_id);
      return {
        ...board,
        columns: without.map((column) =>
          column.id === update.target_column_id
            ? insertCard(column, update.card_id, update.target_position)
            : column
        ),
      };
    }
    case "delete_card": {
      if (!board.cards[update.card_id]) return board;
      const { [update.card_id]: _removed, ...cards } = board.cards;
      return { cards, columns: removeCardFromColumns(board.columns, update.card_id) };
    }
    case "rename_column": {
      if (!board.columns.some((column) => column.id === update.column_id)) return board;
      return {
        ...board,
        columns: board.columns.map((column) =>
          column.id === update.column_id ? { ...column, title: update.title } : column
        ),
      };
    }
  }
};
