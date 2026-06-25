import { render, screen, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { AIChatSidebar } from "@/components/AIChatSidebar";
import type { ChatStreamEvent } from "@/lib/api";

const { mockSendChatMessage } = vi.hoisted(() => ({
  mockSendChatMessage: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  sendChatMessage: mockSendChatMessage,
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
}));

/** Yield each event in `events` from an async generator. */
const streamOf = async function* (events: ChatStreamEvent[]) {
  for (const event of events) {
    yield event;
  }
};

const flushAsync = async () => {
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    await Promise.resolve();
  });
};

const renderOpenSidebar = (props: Parameters<typeof AIChatSidebar>[0]) => {
  const view = render(<AIChatSidebar {...props} />);
  // The chat panel is hidden until the floating button is clicked.
  const openButton = screen.getByRole("button", { name: /open ai chat/i });
  return { ...view, openButton };
};

describe("AIChatSidebar", () => {
  let scrollSpy: ReturnType<typeof vi.fn>;
  let originalScrollTo: typeof HTMLElement.prototype.scrollTo;

  beforeEach(() => {
    mockSendChatMessage.mockReset();
    scrollSpy = vi.fn();
    originalScrollTo = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = function () {
      scrollSpy();
    };
  });

  afterEach(() => {
    HTMLElement.prototype.scrollTo = originalScrollTo;
  });

  it("starts closed with a floating open button", () => {
    render(
      <AIChatSidebar
        boardId="1"
        token="t"
        onApplyUpdate={vi.fn(async () => {})}
      />
    );

    const openButton = screen.getByRole("button", { name: /open ai chat/i });
    expect(openButton).toBeInTheDocument();
    // The panel is in the DOM but hidden until opened.
    const panel = screen.getByLabelText("AI chat sidebar");
    expect(panel).toHaveAttribute("hidden");
  });

  it("opens on click and shows an empty state", async () => {
    const { openButton } = renderOpenSidebar({
      boardId: "1",
      token: "t",
      onApplyUpdate: vi.fn(async () => {}),
    });

    await userEvent.click(openButton);
    const panel = screen.getByLabelText("AI chat sidebar");
    expect(panel).not.toHaveAttribute("hidden");
    expect(
      screen.getByText(/Ask the AI to add, move, rename, or delete cards/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /send message/i })).toBeDisabled();
  });

  it("sends a message, streams the assistant reply, and calls onApplyUpdate for each update", async () => {
    mockSendChatMessage.mockImplementationOnce(() =>
      streamOf([
        { type: "delta", text: "Added " },
        { type: "delta", text: "a card." },
        {
          type: "updates",
          message: "Added a card.",
          kanban_updates: [
            { operation: "create_card", column_id: "col-backlog", title: "X", details: "d" },
          ],
        },
      ])
    );
    const onApplyUpdate = vi.fn(async () => {});

    const { openButton } = renderOpenSidebar({
      boardId: "42",
      token: "t",
      onApplyUpdate,
    });
    await userEvent.click(openButton);

    const textarea = screen.getByLabelText(/chat input/i);
    await userEvent.type(textarea, "Add X to Backlog");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByText("Added a card.")).toBeInTheDocument()
    );

    expect(mockSendChatMessage).toHaveBeenCalledWith(
      "42",
      "Add X to Backlog",
      [],
      "t"
    );
    expect(onApplyUpdate).toHaveBeenCalledTimes(1);
    expect(onApplyUpdate).toHaveBeenCalledWith({
      operation: "create_card",
      column_id: "col-backlog",
      title: "X",
      details: "d",
    });
    expect(screen.getByText("Add X to Backlog")).toBeInTheDocument();
    expect(screen.getByText(/Applied 1 change/i)).toBeInTheDocument();
  });

  it("includes the previous user + assistant turn in history on follow-up", async () => {
    mockSendChatMessage
      .mockImplementationOnce(() =>
        streamOf([{ type: "updates", message: "First reply.", kanban_updates: [] }])
      )
      .mockImplementationOnce(() =>
        streamOf([{ type: "updates", message: "Second reply.", kanban_updates: [] }])
      );

    const { openButton } = renderOpenSidebar({
      boardId: "1",
      token: "t",
      onApplyUpdate: vi.fn(async () => {}),
    });
    await userEvent.click(openButton);

    const textarea = screen.getByLabelText(/chat input/i);
    await userEvent.type(textarea, "first");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));
    await flushAsync();

    await userEvent.type(textarea, "second");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));
    await flushAsync();

    const calls = mockSendChatMessage.mock.calls;
    expect(calls[0][2]).toEqual([]);
    expect(calls[1][2]).toEqual([
      { role: "user", content: "first" },
      { role: "assistant", content: "First reply." },
    ]);
  });

  it("renders an assistant error bubble when the stream throws", async () => {
    mockSendChatMessage.mockImplementationOnce(async function* () {
      throw new Error("network down");
    });

    const { openButton } = renderOpenSidebar({
      boardId: "1",
      token: "t",
      onApplyUpdate: vi.fn(async () => {}),
    });
    await userEvent.click(openButton);

    const textarea = screen.getByLabelText(/chat input/i);
    await userEvent.type(textarea, "hello");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByText(/Could not reach the AI assistant/i)).toBeInTheDocument()
    );
  });

  it("renders an assistant error bubble when the stream emits an error event", async () => {
    mockSendChatMessage.mockImplementationOnce(() =>
      streamOf([{ type: "error", message: "OpenRouter rate limit reached" }])
    );

    const { openButton } = renderOpenSidebar({
      boardId: "1",
      token: "t",
      onApplyUpdate: vi.fn(async () => {}),
    });
    await userEvent.click(openButton);

    const textarea = screen.getByLabelText(/chat input/i);
    await userEvent.type(textarea, "hi");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByText(/rate limit/i)).toBeInTheDocument()
    );
  });

  it("shows a thinking indicator while loading and disables the input", async () => {
    let yieldNext: ((event: ChatStreamEvent) => void) | null = null;
    mockSendChatMessage.mockImplementationOnce(async function* () {
      // Wait for the test to call `resume` before yielding the first event.
      const first: ChatStreamEvent = await new Promise((resolve) => {
        yieldNext = resolve;
      });
      yield first;
    });

    const { openButton } = renderOpenSidebar({
      boardId: "1",
      token: "t",
      onApplyUpdate: vi.fn(async () => {}),
    });
    await userEvent.click(openButton);

    await userEvent.type(screen.getByLabelText(/chat input/i), "hi");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByText(/thinking/i)).toBeInTheDocument()
    );
    expect(screen.getByLabelText(/chat input/i)).toBeDisabled();

    await act(async () => {
      yieldNext?.({ type: "updates", message: "ok", kanban_updates: [] });
      await Promise.resolve();
    });
  });

  it("Enter sends and Shift+Enter inserts a newline", async () => {
    mockSendChatMessage.mockImplementation(() =>
      streamOf([{ type: "updates", message: "ok", kanban_updates: [] }])
    );

    const { openButton } = renderOpenSidebar({
      boardId: "1",
      token: "t",
      onApplyUpdate: vi.fn(async () => {}),
    });
    await userEvent.click(openButton);

    const textarea = screen.getByLabelText(/chat input/i) as HTMLTextAreaElement;
    textarea.focus();
    await userEvent.type(textarea, "hello");
    await userEvent.keyboard("{Enter}");

    await flushAsync();
    expect(mockSendChatMessage).toHaveBeenCalledTimes(1);

    await userEvent.type(textarea, " world");
    await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
    expect((textarea).value).toContain("\n");
    expect(mockSendChatMessage).toHaveBeenCalledTimes(1);
  });

  it("calls scrollTo when a new message arrives", async () => {
    mockSendChatMessage.mockImplementationOnce(() =>
      streamOf([{ type: "updates", message: "ok", kanban_updates: [] }])
    );

    const { openButton } = renderOpenSidebar({
      boardId: "1",
      token: "t",
      onApplyUpdate: vi.fn(async () => {}),
    });
    await userEvent.click(openButton);

    scrollSpy.mockClear();
    await userEvent.type(screen.getByLabelText(/chat input/i), "hi");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => expect(scrollSpy).toHaveBeenCalled());
  });

  it("toggles the panel closed via the close button", async () => {
    const { openButton } = renderOpenSidebar({
      boardId: "1",
      token: "t",
      onApplyUpdate: vi.fn(async () => {}),
    });
    await userEvent.click(openButton);
    const panel = screen.getByLabelText("AI chat sidebar");
    expect(panel).not.toHaveAttribute("hidden");

    const closeButton = screen.getByRole("button", { name: /close ai chat/i });
    await userEvent.click(closeButton);
    expect(panel).toHaveAttribute("hidden");
  });
});
