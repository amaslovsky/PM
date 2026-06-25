import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import clsx from "clsx";
import { sendChatMessage, ApiError } from "@/lib/api";
import { createId } from "@/lib/kanban";
import type {
  ChatMessage,
  ConversationTurn,
  KanbanUpdate,
} from "@/lib/aiChat";

type AIChatSidebarProps = {
  boardId: string;
  token: string;
  onApplyUpdate: (update: KanbanUpdate) => Promise<void>;
};

const buildHistory = (messages: ChatMessage[]): ConversationTurn[] =>
  messages
    .filter((message) => !message.isError)
    .map((message) => ({ role: message.role, content: message.content }));

const friendlyError = (error: unknown): string => {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Invalid API key. Check the OPENROUTER_API_KEY in the backend .env.";
    if (error.status === 429) return "Rate limit reached. Try again in a moment.";
    if (error.status === 502) return "The AI returned an unexpected response. Try rephrasing.";
    if (error.status === 504) return "The AI took too long to respond. Try again.";
    return error.message;
  }
  return "Could not reach the AI assistant.";
};

export const AIChatSidebar = ({
  boardId,
  token,
  onApplyUpdate,
}: AIChatSidebarProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    // JSDOM doesn't implement scrollTo; bail in test environments where the
    // method is missing. Production browsers ship the method natively.
    if (typeof node.scrollTo !== "function") return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages.length, isLoading]);

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    const userMessage: ChatMessage = {
      id: createId("msg"),
      role: "user",
      content: trimmed,
    };
    const assistantId = createId("msg");
    setMessages((prev) => [
      ...prev,
      userMessage,
      { id: assistantId, role: "assistant", content: "" },
    ]);
    setInput("");
    setIsLoading(true);

    let finalMessage = "";
    let updates: KanbanUpdate[] = [];
    let streamError: string | null = null;

    try {
      for await (const event of sendChatMessage(
        boardId,
        trimmed,
        buildHistory(messages),
        token
      )) {
        if (event.type === "delta") {
          // Append each text chunk to the assistant message in real time.
          setMessages((prev) =>
            prev.map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + event.text }
                : message
            )
          );
        } else if (event.type === "updates") {
          finalMessage = event.message;
          updates = event.kanban_updates;
          // Replace the streamed draft with the model's authoritative reply,
          // in case it includes final text the model streamed only via the tool.
          setMessages((prev) =>
            prev.map((message) =>
              message.id === assistantId ? { ...message, content: event.message } : message
            )
          );
        } else if (event.type === "error") {
          streamError = event.message;
        }
      }
    } catch (error) {
      streamError = friendlyError(error);
    }

    if (streamError) {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId
            ? { ...message, content: streamError!, isError: true }
            : message
        )
      );
      setIsLoading(false);
      return;
    }

    // Apply each update sequentially. If one fails, mark the message as a
    // partial error and stop the chain so the board stays consistent.
    let applied = 0;
    let applyError: string | null = null;
    for (const update of updates) {
      try {
        await onApplyUpdate(update);
        applied += 1;
      } catch (error) {
        applyError = friendlyError(error);
        break;
      }
    }

    setMessages((prev) =>
      prev.map((message) =>
        message.id === assistantId
          ? {
              ...message,
              content: applyError
                ? `${finalMessage}\n\nStopped after ${applied} of ${updates.length} change${updates.length === 1 ? "" : "s"}: ${applyError}`
                : finalMessage,
              updates: applied > 0 ? updates.slice(0, applied) : undefined,
              isError: applyError !== null,
            }
          : message
      )
    );
    setIsLoading(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Close AI chat" : "Open AI chat"}
        aria-expanded={isOpen}
        aria-controls="ai-chat-popup-panel"
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--secondary-purple)] text-white shadow-[var(--shadow)] transition hover:brightness-110"
      >
        {isOpen ? <CloseIcon /> : <ChatIcon />}
      </button>

      <aside
        id="ai-chat-popup-panel"
        aria-label="AI chat sidebar"
        className={clsx(
          "fixed bottom-24 right-6 z-50 flex w-[min(380px,calc(100vw-3rem))] flex-col rounded-3xl border border-[var(--stroke)] bg-white/95 shadow-[var(--shadow)] backdrop-blur transition-all duration-200",
          "h-[min(560px,calc(100vh-8rem))]",
          isOpen
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0"
        )}
        hidden={!isOpen}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--stroke)] px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--gray-text)]">
              AI Assistant
            </p>
            <h2 className="font-display text-lg font-semibold text-[var(--navy-dark)]">
              Chat with the board
            </h2>
          </div>
          <span className="flex items-center gap-2 rounded-full border border-[var(--stroke)] bg-[var(--surface)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-yellow)]" />
            Beta
          </span>
        </header>

        <div
          ref={scrollRef}
          role="log"
          aria-live="polite"
          aria-label="Chat messages"
          className="flex-1 space-y-3 overflow-y-auto px-5 py-4"
        >
          {messages.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[var(--stroke)] px-4 py-6 text-center text-xs leading-6 text-[var(--gray-text)]">
              Ask the AI to add, move, rename, or delete cards. It sees your full
              board and will respond with changes applied live.
            </div>
          )}
          {messages.map((message) => (
            <ChatBubble key={message.id} message={message} />
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
                Thinking...
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSend}
          className="flex flex-col gap-3 border-t border-[var(--stroke)] px-5 py-4"
        >
          <label htmlFor="chat-input" className="sr-only">
            Chat input
          </label>
          <textarea
            id="chat-input"
            aria-label="Chat input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask the AI to change the board..."
            rows={2}
            disabled={isLoading}
            className="resize-none rounded-2xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)] disabled:cursor-not-allowed disabled:opacity-60"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-[0.2em] text-[var(--gray-text)]">
              Enter to send, Shift+Enter for newline
            </span>
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label="Send message"
              className="rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Send
            </button>
          </div>
        </form>
      </aside>
    </>
  );
};

const ChatIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-6 w-6"
    aria-hidden="true"
  >
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
  </svg>
);

const CloseIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-6 w-6"
    aria-hidden="true"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

type ChatBubbleProps = {
  message: ChatMessage;
};

const ChatBubble = ({ message }: ChatBubbleProps) => {
  const isUser = message.role === "user";

  return (
    <div className={clsx("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={clsx(
          "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm",
          isUser
            ? "bg-[var(--primary-blue)] text-white"
            : message.isError
              ? "border border-[#f5c2c2] bg-[#fff5f5] text-[var(--navy-dark)]"
              : "border border-[var(--stroke)] bg-[var(--surface)] text-[var(--navy-dark)]"
        )}
      >
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
        {message.updates && message.updates.length > 0 && (
          <p
            className={clsx(
              "mt-2 border-t pt-2 text-[10px] font-semibold uppercase tracking-[0.2em]",
              isUser ? "border-white/30 text-white/80" : "border-[var(--stroke)] text-[var(--gray-text)]"
            )}
          >
            Applied {message.updates.length} change{message.updates.length === 1 ? "" : "s"}
          </p>
        )}
      </div>
    </div>
  );
};