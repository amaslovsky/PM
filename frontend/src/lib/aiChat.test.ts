import { applyKanbanUpdate } from "@/lib/aiChat";
import type { BoardData } from "@/lib/kanban";

const baseBoard: BoardData = {
  columns: [
    { id: "col-a", title: "A", cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "B", cardIds: ["card-3"] },
  ],
  cards: {
    "card-1": { id: "card-1", title: "One", details: "D1" },
    "card-2": { id: "card-2", title: "Two", details: "D2" },
    "card-3": { id: "card-3", title: "Three", details: "D3" },
  },
};

describe("applyKanbanUpdate", () => {
  it("create_card appends a new card to the target column", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "create_card",
      column_id: "col-a",
      title: "New",
      details: "Details",
    });

    expect(next.columns[0].cardIds).toHaveLength(3);
    const newId = next.columns[0].cardIds[2];
    expect(next.cards[newId]).toEqual({ id: newId, title: "New", details: "Details" });
    // Original board is untouched (immutable).
    expect(baseBoard.columns[0].cardIds).toHaveLength(2);
  });

  it("create_card is a no-op if the column does not exist", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "create_card",
      column_id: "col-missing",
      title: "New",
      details: "",
    });
    expect(next).toBe(baseBoard);
  });

  it("update_card changes title and details", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "update_card",
      card_id: "card-1",
      title: "Renamed",
      details: "New details",
    });
    expect(next.cards["card-1"]).toEqual({
      id: "card-1",
      title: "Renamed",
      details: "New details",
    });
  });

  it("update_card is a no-op if the card does not exist", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "update_card",
      card_id: "card-missing",
      title: "X",
      details: "",
    });
    expect(next).toBe(baseBoard);
  });

  it("move_card moves a card between columns", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "move_card",
      card_id: "card-1",
      target_column_id: "col-b",
      target_position: 0,
    });
    expect(next.columns[0].cardIds).toEqual(["card-2"]);
    expect(next.columns[1].cardIds).toEqual(["card-1", "card-3"]);
  });

  it("move_card clamps target_position past the end of the column", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "move_card",
      card_id: "card-2",
      target_column_id: "col-b",
      target_position: 99,
    });
    expect(next.columns[1].cardIds).toEqual(["card-3", "card-2"]);
  });

  it("move_card is a no-op if the target column does not exist", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "move_card",
      card_id: "card-1",
      target_column_id: "col-missing",
      target_position: 0,
    });
    expect(next).toBe(baseBoard);
  });

  it("delete_card removes the card from cards and every column", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "delete_card",
      card_id: "card-1",
    });
    expect(next.cards["card-1"]).toBeUndefined();
    expect(next.columns[0].cardIds).toEqual(["card-2"]);
    expect(next.columns[1].cardIds).toEqual(["card-3"]);
  });

  it("delete_card is a no-op if the card does not exist", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "delete_card",
      card_id: "card-missing",
    });
    expect(next).toBe(baseBoard);
  });

  it("rename_column changes the title", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "rename_column",
      column_id: "col-a",
      title: "Renamed",
    });
    expect(next.columns[0].title).toBe("Renamed");
    expect(next.columns[1].title).toBe("B");
  });

  it("rename_column is a no-op if the column does not exist", () => {
    const next = applyKanbanUpdate(baseBoard, {
      operation: "rename_column",
      column_id: "col-missing",
      title: "X",
    });
    expect(next).toBe(baseBoard);
  });
});