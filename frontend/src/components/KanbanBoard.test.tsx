import { render, screen, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { AuthProvider } from "@/lib/auth";
import { KanbanBoard } from "@/components/KanbanBoard";

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

// Mock the API so KanbanBoard doesn't hit the network. Factory is hoisted, so
// the seeded board shape is inlined rather than referenced via a top-level
// import. Columns/cards mirror the production initialData so existing
// `getAllByTestId(/column-/)` and rename / add / delete assertions still apply.
const { mockApi, mockSendChatMessage } = vi.hoisted(() => {
  const seededBoard = {
    id: "1",
    name: "Test",
    columns: [
      { id: "col-backlog", title: "Backlog", cardIds: ["card-1", "card-2"] },
      { id: "col-discovery", title: "Discovery", cardIds: ["card-3"] },
      { id: "col-progress", title: "In Progress", cardIds: ["card-4", "card-5"] },
      { id: "col-review", title: "Review", cardIds: ["card-6"] },
      { id: "col-done", title: "Done", cardIds: ["card-7", "card-8"] },
    ],
    cards: {
      "card-1": { id: "card-1", title: "Card one", details: "Details one" },
      "card-2": { id: "card-2", title: "Card two", details: "Details two" },
      "card-3": { id: "card-3", title: "Card three", details: "Details three" },
      "card-4": { id: "card-4", title: "Card four", details: "Details four" },
      "card-5": { id: "card-5", title: "Card five", details: "Details five" },
      "card-6": { id: "card-6", title: "Card six", details: "Details six" },
      "card-7": { id: "card-7", title: "Card seven", details: "Details seven" },
      "card-8": { id: "card-8", title: "Card eight", details: "Details eight" },
    },
  };
  const mockApi = {
    listBoards: vi.fn(async () => [{ id: "1", name: "Test" }]),
    getBoard: vi.fn(async () => seededBoard),
    renameColumn: vi.fn(async () => ({ id: "1", title: "ok", cardIds: [] })),
    createCard: vi.fn(
      async (_boardId: string, _columnId: string, title: string, details: string) => ({
        id: "99",
        title,
        details,
      })
    ),
    deleteCard: vi.fn(async () => ({ message: "ok" })),
    updateCard: vi.fn(
      async (_boardId: string, _columnId: string, cardId: string, title: string, details: string) => ({
        id: cardId,
        title,
        details,
      })
    ),
    moveCardRequest: vi.fn(async () => seededBoard),
  };
  const mockSendChatMessage = vi.fn(async () => ({ message: "ok", kanban_updates: [] }));
  return { mockApi, mockSendChatMessage };
});

vi.mock("@/lib/api", () => ({
  apiFetch: vi.fn(),
  listBoards: mockApi.listBoards,
  getBoard: mockApi.getBoard,
  renameColumn: mockApi.renameColumn,
  createCard: mockApi.createCard,
  deleteCard: mockApi.deleteCard,
  updateCard: mockApi.updateCard,
  moveCardRequest: mockApi.moveCardRequest,
  sendChatMessage: mockSendChatMessage,
}));

// Drains the async board-load effect (listBoards -> getBoard -> setBoard).
// The mock returns immediately, but the chained awaits mean multiple microtask
// ticks are needed before the tree stabilizes.
const flushBoardLoad = async () => {
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    await Promise.resolve();
  });
};

describe("KanbanBoard", () => {
  beforeEach(() => {
    localStorage.clear();
    mockApi.renameColumn.mockClear();
    mockApi.createCard.mockClear();
    mockApi.deleteCard.mockClear();
    mockApi.updateCard.mockClear();
    mockApi.moveCardRequest.mockClear();
    // Seed an authenticated session so the board-load useEffect doesn't bail
    // on `!token` and the mutation handlers reach the optimistic-insert path.
    localStorage.setItem(
      "auth",
      JSON.stringify({ isAuthenticated: true, username: "user", token: "test-token" })
    );
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("renders five columns", async () => {
    render(
      <AuthProvider>
        <KanbanBoard />
      </AuthProvider>
    );
    await flushBoardLoad();
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("renames a column", async () => {
    render(
      <AuthProvider>
        <KanbanBoard />
      </AuthProvider>
    );
    await flushBoardLoad();
    const column = getFirstColumn();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(input).toHaveValue("New Name");
  });

  it("adds and removes a card", async () => {
    render(
      <AuthProvider>
        <KanbanBoard />
      </AuthProvider>
    );
    await flushBoardLoad();
    const column = getFirstColumn();
    const addButton = within(column).getByRole("button", {
      name: /add a card/i,
    });
    await userEvent.click(addButton);

    const titleInput = within(column).getByPlaceholderText(/card title/i);
    await userEvent.type(titleInput, "New card");
    const detailsInput = within(column).getByPlaceholderText(/details/i);
    await userEvent.type(detailsInput, "Notes");

    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();

    const deleteButton = within(column).getByRole("button", {
      name: /delete new card/i,
    });
    await userEvent.click(deleteButton);

    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
  });

  it("renders a floating button that opens the AI chat pop-up", async () => {
    render(
      <AuthProvider>
        <KanbanBoard />
      </AuthProvider>
    );
    await flushBoardLoad();
    const openButton = screen.getByRole("button", { name: /open ai chat/i });
    expect(openButton).toBeInTheDocument();
    // The chat panel is hidden (hidden attr) until the button is clicked.
    const panel = screen.getByLabelText("AI chat sidebar");
    expect(panel).toHaveAttribute("hidden");

    await userEvent.click(openButton);
    expect(panel).not.toHaveAttribute("hidden");
    expect(screen.getByText(/chat with the board/i)).toBeInTheDocument();
  });

  it("edits a card title via the click-to-edit field", async () => {
    render(
      <AuthProvider>
        <KanbanBoard />
      </AuthProvider>
    );
    await flushBoardLoad();
    const titleButton = screen.getByLabelText("Edit title of Card one");
    await userEvent.click(titleButton);
    const titleInput = screen.getByLabelText("Edit title of Card one") as HTMLInputElement;
    expect(titleInput.tagName).toBe("INPUT");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Card one renamed");
    await userEvent.tab();
    expect(await screen.findByText("Card one renamed")).toBeInTheDocument();
    expect(mockApi.updateCard).toHaveBeenCalledWith(
      "1",
      "col-backlog",
      "card-1",
      "Card one renamed",
      "Details one",
      "test-token"
    );
  });

  it("edits a card's details via the click-to-edit field", async () => {
    render(
      <AuthProvider>
        <KanbanBoard />
      </AuthProvider>
    );
    await flushBoardLoad();
    const detailsButton = screen.getByLabelText("Edit details of Card two");
    await userEvent.click(detailsButton);
    const detailsInput = screen.getByLabelText("Edit details of Card two") as HTMLTextAreaElement;
    expect(detailsInput.tagName).toBe("TEXTAREA");
    await userEvent.clear(detailsInput);
    await userEvent.type(detailsInput, "Updated details");
    await userEvent.tab();
    expect(await screen.findByText("Updated details")).toBeInTheDocument();
    expect(mockApi.updateCard).toHaveBeenCalledWith(
      "1",
      "col-backlog",
      "card-2",
      "Card two",
      "Updated details",
      "test-token"
    );
  });

  it("reverts an in-progress edit on Escape", async () => {
    render(
      <AuthProvider>
        <KanbanBoard />
      </AuthProvider>
    );
    await flushBoardLoad();
    const titleButton = screen.getByLabelText("Edit title of Card one");
    await userEvent.click(titleButton);
    const titleInput = screen.getByLabelText("Edit title of Card one") as HTMLInputElement;
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Should not save");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByText("Should not save")).not.toBeInTheDocument();
    expect(screen.getByText("Card one")).toBeInTheDocument();
    expect(mockApi.updateCard).not.toHaveBeenCalled();
  });

});
