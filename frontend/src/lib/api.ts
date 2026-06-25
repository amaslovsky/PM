import type { BoardData, Card } from "@/lib/kanban";
import type { ConversationTurn, KanbanUpdate } from "@/lib/aiChat";

const API_BASE = "";

type LoginResponse = {
  access_token: string;
  token_type: string;
  username: string;
};

export type BoardSummary = {
  id: string;
  name: string;
};

type ApiOptions = {
  method?: string;
  token?: string | null;
  body?: unknown;
};

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const readError = async (response: Response) => {
  try {
    const data = await response.json();
    if (typeof data.detail === "string") {
      return data.detail;
    }
  } catch {
    return "Request failed";
  }
  return "Request failed";
};

export const apiFetch = async <T>(
  path: string,
  { method = "GET", token, body }: ApiOptions = {}
): Promise<T> => {
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const request = () =>
    fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let response = await request();
  if (!response.ok && method === "GET" && response.status >= 500) {
    response = await request();
  }

  if (!response.ok) {
    throw new ApiError(response.status, await readError(response));
  }

  return response.json() as Promise<T>;
};

export const loginRequest = (username: string, password: string) =>
  apiFetch<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: { username, password },
  });

export const logoutRequest = (token: string | null) =>
  apiFetch<{ message: string }>("/api/auth/logout", {
    method: "POST",
    token,
  });

export const listBoards = (token: string) =>
  apiFetch<BoardSummary[]>("/api/boards", { token });

export const getBoard = (boardId: string, token: string) =>
  apiFetch<BoardData & { id: string; name: string }>(`/api/boards/${boardId}`, {
    token,
  });

export const renameColumn = (boardId: string, columnId: string, title: string, token: string) =>
  apiFetch(`/api/boards/${boardId}/columns/${columnId}`, {
    method: "PUT",
    token,
    body: { title },
  });

export const createCard = (
  boardId: string,
  columnId: string,
  title: string,
  details: string,
  token: string
) =>
  apiFetch<Card>(`/api/boards/${boardId}/columns/${columnId}/cards`, {
    method: "POST",
    token,
    body: { title, details },
  });

export const deleteCard = (boardId: string, columnId: string, cardId: string, token: string) =>
  apiFetch(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}`, {
    method: "DELETE",
    token,
  });

export const updateCard = (
  boardId: string,
  columnId: string,
  cardId: string,
  title: string,
  details: string,
  token: string
) =>
  apiFetch<Card>(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}`, {
    method: "PUT",
    token,
    body: { title, details },
  });

export const moveCardRequest = (
  boardId: string,
  cardId: string,
  sourceColumnId: string,
  targetColumnId: string,
  targetPosition: number,
  token: string
) =>
  apiFetch<BoardData & { id: string; name: string }>(`/api/boards/${boardId}/cards/move`, {
    method: "POST",
    token,
    body: {
      cardId: Number(cardId),
      sourceColumnId: Number(sourceColumnId),
      targetColumnId: Number(targetColumnId),
      targetPosition,
    },
  });

/** Server-sent events from /api/ai/chat. */
export type ChatStreamEvent =
  | { type: "delta"; text: string }
  | { type: "updates"; kanban_updates: KanbanUpdate[]; message: string }
  | { type: "error"; message: string };

/** POST /api/ai/chat and stream the response as SSE events.
 *
 * The endpoint streams `text/event-stream` lines like:
 *   data: {"type":"delta","text":"..."}\n\n
 *   data: {"type":"updates","kanban_updates":[...],"message":"..."}\n\n
 *   data: {"type":"error","message":"..."}\n\n
 *
 * Yields parsed `ChatStreamEvent`s. HTTP-level errors (non-200 status) raise
 * an `ApiError` before any events are yielded.
 */
export const sendChatMessage = async function* (
  boardId: string,
  message: string,
  history: ConversationTurn[],
  token: string
): AsyncGenerator<ChatStreamEvent> {
  const response = await fetch(`${API_BASE}/api/ai/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      board_id: Number(boardId),
      message,
      conversation_history: history,
    }),
  });

  if (!response.ok) {
    throw new ApiError(response.status, await readError(response));
  }
  if (!response.body) {
    throw new ApiError(502, "AI chat response had no body");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE events are separated by a blank line. Split on \n\n and keep the
    // trailing partial chunk in the buffer.
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      const line = chunk
        .split("\n")
        .find((entry) => entry.startsWith("data: "));
      if (!line) continue;
      const payload = line.slice("data: ".length);
      try {
        const event = JSON.parse(payload) as ChatStreamEvent;
        yield event;
      } catch {
        // Ignore malformed lines; the next event may still be valid.
      }
    }
  }
};

