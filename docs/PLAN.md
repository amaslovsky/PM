# Project Management MVP - Detailed Implementation Plan

## Overview

Building a full-stack Project Management Kanban application with an AI chat assistant. The app will have user authentication, persistent data storage, and AI-powered task management.

---

## Part 1: Plan COMPLETED

### Objective
Enrich the overall project plan with detailed substeps, test requirements, and success criteria. Document existing frontend architecture.

### Substeps
- [ ] Review AGENTS.md (business requirements)
- [ ] Analyze existing frontend code and architecture
- [ ] Create frontend/AGENTS.md documenting code structure
- [ ] Break down Parts 2-10 into detailed, actionable substeps
- [ ] Define test strategies for each part
- [ ] Define success criteria for each part
- [ ] Create task checklist for each part
- [ ] Get user approval before proceeding

### Tests Required
- Code review: Verify frontend/AGENTS.md is complete and accurate

### Success Criteria
- [ ] frontend/AGENTS.md created and documents all components, data model, and architecture
- [ ] PLAN.md enriched with detailed substeps for all 10 parts
- [ ] Each part has clear test strategy and success criteria
- [ ] User has reviewed and approved the plan

---

## Part 2: Scaffolding - Docker, Backend, and Start/Stop Scripts COMPLETED

### Objective
Set up Docker infrastructure, FastAPI backend skeleton, and cross-platform start/stop scripts. Serve a "hello world" static HTML page and verify basic API connectivity.

### Substeps
- [x] Create Dockerfile with Python 3.11+, uv package manager
- [x] Create .dockerignore to exclude unnecessary files
- [x] Create backend/ directory structure (app/, tests/, etc.)
- [x] Initialize backend with FastAPI and basic project structure
- [x] Create requirements.txt or uv.lock file with base dependencies
- [x] Create main.py FastAPI app with `/` route serving static HTML
- [x] Create `/api/health` endpoint for connectivity testing
- [x] Create `scripts/start-mac.sh` for macOS
- [x] Create `scripts/start-linux.sh` for Linux
- [x] Create `scripts/start-windows.bat` for Windows
- [x] Create `scripts/stop-mac.sh` for macOS
- [x] Create `scripts/stop-linux.sh` for Linux
- [x] Create `scripts/stop-windows.bat` for Windows
- [x] Test Docker build locally
- [x] Verify app runs in Docker container
- [x] Verify `/` serves static HTML with success message
- [x] Verify `/api/health` returns JSON response

### Tests Required
- [x] Manual: Docker build succeeds
- [x] Manual: Container starts without errors
- [x] Manual: Browser can access http://localhost:8000 and see "Hello World" HTML
- [x] Manual: API call to http://localhost:8000/api/health returns JSON with status
- [x] Docker: App exits gracefully with stop script

### Success Criteria
- [x] Dockerfile exists and builds successfully
- [x] Backend app runs in Docker container
- [x] Static HTML page displayed at http://localhost:8000
- [x] `/api/health` endpoint responds with JSON
- [x] Start script works on all three platforms (Mac, Linux, Windows)
- [x] Stop script gracefully terminates the container on all three platforms
- [x] No console errors on startup

---

## Part 3: Add Frontend Build & Serve Static Files COMPLETED

### Objective
Integrate the built NextJS frontend into the Docker setup. The backend serves the static frontend at `/`, and the Kanban board demo is visible.

### Substeps
- [x] Update NextJS frontend build configuration if needed
- [x] Add npm run build to frontend package.json if missing
- [x] Update Dockerfile to multi-stage build:
  - [x] Stage 1: Build NextJS frontend
  - [x] Stage 2: Build/copy Python backend with built frontend
- [x] Create fastapi.staticfiles route to serve frontend/.next/static
- [x] Update `/` route in main.py to serve frontend HTML (from frontend/.next)
- [x] Add frontend/ build artifacts to .dockerignore (only include dist)
- [x] Test Docker build with frontend included
- [x] Verify Kanban board renders at http://localhost:8000
- [x] Verify CSS/JS files load correctly
- [x] Verify all components render (columns, cards, buttons)

### Tests Required
- [x] Manual: Docker build succeeds with frontend included
- [x] Manual: Kanban board visible at http://localhost:8000
- [x] Manual: Can rename columns in UI
- [x] Manual: Can add cards to columns
- [x] Manual: Can delete cards from columns
- [x] Manual: Drag-and-drop works for moving cards
- [x] Unit: Run frontend tests (npm run test:unit in container build)
- [x] Unit: Run backend health check test

### Success Criteria
- [x] Dockerfile multi-stage build completes without errors
- [x] Kanban board fully rendered at http://localhost:8000
- [x] All Kanban features work (rename, add, delete, drag)
- [x] Styling is intact (colors, fonts, layout)
- [x] Frontend unit tests pass
- [x] No 404 errors for CSS or JS files
- [x] Page loads in < 2 seconds

---

## Part 4: Add User Sign In & Sign Out COMPLETED

### Objective
Implement login page with hardcoded credentials ("user", "password"). Users cannot see Kanban without signing in. Add logout functionality.

### Substeps
- [x] Create frontend/src/components/LoginPage.tsx component
- [x] Design login form with email/username and password inputs
- [x] Add password visibility toggle
- [x] Create auth context/hook for managing login state
- [x] Store auth state in localStorage for persistence across page reloads
- [x] Update frontend/src/app/page.tsx to show login or board based on auth state
- [x] Add login validation (username: "user", password: "password")
- [x] Show error message on invalid credentials
- [x] Add logout button to board header
- [x] Implement logout functionality (clear localStorage, redirect to login)
- [x] Add redirect guards (cannot access board if not logged in)
- [x] Test login flow
- [x] Test logout flow
- [x] Test page reload preserves login state

### Tests Required
- [x] Unit: LoginPage component renders
- [x] Unit: Form validation (rejects empty fields)
- [x] Unit: Rejects invalid credentials
- [x] Unit: Accepts valid credentials ("user", "password")
- [x] Unit: Logout clears auth state
- [x] Unit: Login state persists on page reload
- [x] Integration: Full login → board → logout flow
- [x] Manual: Visual inspection of login page styling

### Success Criteria
- [x] Login page displays when not authenticated
- [x] Kanban board not accessible without login
- [x] Login with correct credentials ("user", "password") grants access
- [x] Login with incorrect credentials shows error
- [x] Logout button visible on board
- [x] Clicking logout returns to login page
- [x] Refreshing page keeps user logged in
- [x] All login/logout tests pass
- [x] Styling matches brand (color scheme from AGENTS.md)

---

## Part 5: Database Schema Modeling COMPLETED

### Objective
Design and document a SQLite database schema for the Kanban board. Schema should support multiple users and persistent board state.

### Substeps
- [x] Define User table schema:
  - [x] id (primary key)
  - [x] username (unique)
  - [x] password_hash
  - [x] created_at
- [x] Define Board table schema:
  - [x] id (primary key)
  - [x] user_id (foreign key)
  - [x] name
  - [x] created_at
  - [x] updated_at
- [x] Define Column table schema:
  - [x] id (primary key)
  - [x] board_id (foreign key)
  - [x] title
  - [x] position (for ordering)
  - [x] created_at
- [x] Define Card table schema:
  - [x] id (primary key)
  - [x] column_id (foreign key)
  - [x] title
  - [x] details
  - [x] position (for ordering within column)
  - [x] created_at
  - [x] updated_at
- [x] Create docs/DATABASE.md documenting schema design decisions
- [x] Document relationships and constraints
- [x] Document data types and validation rules
- [x] Document example queries for common operations
- [x] Save schema as JSON format in docs/schema.json

### Tests Required
- [x] Schema review: Verify all required fields present
- [x] Schema review: Verify relationships are correct
- [x] Schema review: Verify no circular dependencies

### Success Criteria
- [x] docs/DATABASE.md created with clear schema explanation
- [x] docs/schema.json contains complete JSON schema definition
- [x] All relationships documented
- [x] User can review and approve schema design

---

## Part 6: Backend API Routes & Database

### Objective
Implement FastAPI routes to handle Kanban operations. Database is created automatically on first run.

### Substeps
- [x] Add SQLAlchemy ORM to dependencies
- [x] Create database models (User, Board, Column, Card)
- [x] Add database initialization logic (creates tables on startup if missing)
- [x] Create database session management
- [x] Implement POST /api/auth/login (validate credentials, return token)
- [x] Implement POST /api/auth/logout
- [x] Implement GET /api/boards (list user's boards)
- [x] Implement GET /api/boards/{boardId} (get full board with columns and cards)
- [x] Implement PUT /api/boards/{boardId}/columns/{columnId} (rename column)
- [x] Implement POST /api/boards/{boardId}/columns/{columnId}/cards (create card)
- [x] Implement PUT /api/boards/{boardId}/columns/{columnId}/cards/{cardId} (update card)
- [x] Implement DELETE /api/boards/{boardId}/columns/{columnId}/cards/{cardId} (delete card)
- [x] Implement POST /api/boards/{boardId}/cards/move (move card between columns)
- [x] Add request/response validation with Pydantic models
- [x] Add authentication middleware to protect routes
- [x] Add error handling for missing resources (404) and unauthorized (401)
- [x] Create unit tests for all API routes
- [x] Test database creation on first run
- [x] Test CRUD operations

### Tests Required
- [x] Unit: All CRUD operations work correctly
- [x] Unit: Database creates on first run
- [x] Unit: Invalid requests return 400
- [x] Unit: Unauthorized requests return 401
- [x] Unit: Missing resources return 404
- [x] Unit: Column rename persists in DB
- [x] Unit: Card create/update/delete persists in DB
- [x] Unit: Card move between columns persists
- [x] Integration: Full workflow (login → get board → create card → move card)

### Success Criteria
- [x] SQLite database creates automatically on startup
- [x] All API routes implemented and functional
- [x] All unit tests pass
- [x] Database persists data across app restarts
- [x] Error responses are clear and consistent
- [x] API responses match expected JSON structure

---

## Part 7: Connect Frontend to Backend API

### Objective
Update the frontend to use the backend API instead of local state. All Kanban operations persist to the database.

### Substeps
- [x] Create frontend/src/lib/api.ts with fetch wrapper
- [x] Update login to call POST /api/auth/login
- [x] Store JWT token from login response
- [x] Add token to all API requests (Authorization header)
- [x] Update KanbanBoard to fetch board data from GET /api/boards/{boardId}
- [x] Update column rename to call PUT /api/boards/{boardId}/columns/{columnId}
- [x] Update card add to call POST /api/boards/{boardId}/columns/{columnId}/cards
- [x] Update card delete to call DELETE /api/boards/{boardId}/columns/{columnId}/cards/{cardId}
- [x] Update card move to call POST /api/boards/{boardId}/cards/move
- [x] Add loading states during API calls
- [x] Add error handling and user-friendly error messages
- [x] Implement optimistic UI updates
- [x] Add API error retry logic
- [x] Test all operations persist to backend
- [x] Verify data survives page reload

### Tests Required
- Unit: API wrapper handles requests correctly
- Unit: Token is sent with all requests
- Integration: Login flow calls backend
- Integration: Board data loads from backend
- Integration: Column rename persists in backend
- Integration: Card operations persist in backend
- Integration: Page reload shows updated data from backend
- Manual: Full workflow with persistence

### Success Criteria
- [x] All frontend operations call backend API
- [x] JWT token included in all requests
- [x] Data persists across page reloads
- [x] All API integration tests pass
- [x] Error messages displayed for failed operations
- [x] Loading indicators shown during API calls
- [x] No console errors

---

## Part 8: AI Connectivity via OpenRouter

> **Deviation from the original plan**: the original Part 8 + Part 9 split into `/api/ai/test` (connectivity) and `/api/ai/chat` (with Kanban context) has been collapsed. This part ships `POST /api/ai/chat` with a basic `{board_id, message} -> {reply}` shape today, and Part 9 will extend the same endpoint additively (board state + structured outputs). The model used is `openai/gpt-oss-120b:free` per `AGENTS.md` (not `openai/gpt-4-turbo` from the original plan), and the module lives at `backend/app/ai.py` (not `backend/lib/ai.py`). Tests hit the live OpenRouter API with no mocking and `pytest.skip` cleanly when `OPENROUTER_API_KEY` is absent.

### Objective
Verify the backend can make live API calls to OpenRouter. Expose a basic `POST /api/ai/chat` endpoint that returns a model reply. Part 9 will extend it with Kanban context and structured outputs.

### Substeps
- [x] Add `openai==2.43.0` to `backend/requirements.txt`
- [x] Create `backend/app/ai.py` with lazy `OpenAI` client (`base_url=https://openrouter.ai/api/v1`, timeout=30s) and a `chat(prompt, *, model, timeout)` function
- [x] Add `ChatRequest` and `ChatResponse` Pydantic models to `backend/app/schemas.py`
- [x] Register `POST /api/ai/chat` inside `create_app` in `backend/main.py`; require auth; map `openai.AuthenticationError` to 401, `RateLimitError` to 429, `APITimeoutError` to 504, `APIStatusError` to 502, `APIError` to 500
- [x] Add 3 tests to `backend/tests/test_api.py`: live "2+2" reply (skipped without key), auth required (skipped without key), empty-message validation (always runs)
- [x] Verify all 10 tests pass against the live OpenRouter API

### Tests Required
- Unit: `POST /api/ai/chat` rejects an empty `message` with 400
- Unit: `POST /api/ai/chat` returns 403 without an auth token
- Live (skipped when `OPENROUTER_API_KEY` is unset): `POST /api/ai/chat` returns a reply containing "4" for a 2+2 prompt
- Manual: curl login + chat with a 2+2 prompt, verify the reply contains "4"
- Manual: override `OPENROUTER_API_KEY` to an invalid value, verify the endpoint returns 401

### Success Criteria
- [x] `pip install -r requirements.txt` succeeds with `openai==2.43.0`
- [x] All 10 backend tests pass (`pytest tests/ -v`) when `OPENROUTER_API_KEY` is set
- [x] The 2 live tests skip cleanly when `OPENROUTER_API_KEY` is unset
- [x] `POST /api/ai/chat` returns a model reply in under 10 seconds
- [x] Invalid API key returns 401 (verified via `OPENROUTER_API_KEY=sk-or-v1-invalid`)
- [x] Auth and empty-message validation work

---

## Part 9: AI with Kanban Context & Structured Outputs

### Objective
Extend the existing `POST /api/ai/chat` endpoint (built in Part 8) to send the full Kanban board state and conversation history. The AI responds with structured output containing the reply text and optional Kanban updates.

### Substeps
- [x] Validate `board_id` against the user's board (call `get_user_board` from `main.py`)
- [x] Extend `ChatRequest` Pydantic model to accept optional `conversation_history`
- [x] Update `ChatResponse` Pydantic model to include optional `kanban_updates` (array of card/column changes)
- [x] Build prompt that includes:
  - [x] System instruction (you are a Kanban assistant)
  - [x] Full Kanban state as JSON (from `serialize_board`)
  - [x] Conversation history
  - [x] User's current message
- [x] Call OpenRouter with structured output format
- [x] Parse response to extract message and updates
- [x] Create system instruction for AI including:
  - [x] How to suggest card/column changes
  - [x] JSON format for Kanban updates
- [x] Add unit tests for prompt building
- [x] Add integration tests for full AI flow
- [x] Test AI response parsing

### Tests Required
- Unit: Prompt includes full board state
- Unit: Prompt includes conversation history
- Unit: Response parsing extracts message correctly
- Unit: Response parsing extracts Kanban updates
- Integration: Full flow (request → AI call → response)
- Manual: Test with realistic Kanban scenario

The 5 unit tests for prompt-building and response parsing are pure (no API key needed). The 2 live tests skip without `OPENROUTER_API_KEY`.

### Success Criteria
- [x] AI receives full Kanban board state
- [x] AI receives conversation history
- [x] AI response includes message text
- [x] AI response optionally includes Kanban updates
- [x] Response parsing works correctly
- [x] All tests pass
- [x] Example conversation shows AI understanding context

---

## Part 10: AI Chat Sidebar UI & Kanban Updates

### Objective
Create a beautiful chat sidebar where users can chat with the AI. AI responses can update the Kanban in real-time.

### Substeps
- [x] Create frontend/src/components/AIChatSidebar.tsx component
- [x] Design sidebar layout (fixed right edge, collapsible)
- [x] Create chat message display (user messages vs AI responses)
- [x] Create message input form
- [x] Implement auto-scroll to latest message
- [x] Add loading indicator during AI response
- [x] Connect to POST /api/ai/chat endpoint
- [x] Store conversation history in state
- [x] Pass full message history to API
- [x] Apply Kanban updates from AI response to board state
- [x] Show animation/notification when AI updates cards
- [x] Add error handling for chat errors
- [x] Test message sending and receiving
- [x] Test Kanban updates from AI
- [x] Add accessibility features (ARIA labels, keyboard nav)
- [x] Style sidebar to match brand colors
- [x] Test responsive design on mobile

### Tests Required
- Unit: AIChatSidebar renders
- Unit: Message input form works
- Unit: Messages display correctly (user vs AI)
- Unit: Kanban updates applied from AI response
- Integration: Send message → AI response → Kanban updates
- Manual: Full chat workflow
- Manual: Visual inspection of styling
- Accessibility: Keyboard navigation works
- Accessibility: Screen reader compatible

`update_card` AI updates apply locally only — there is no `PATCH /api/boards/{b}/columns/{c}/cards/{card}` endpoint yet. A follow-up Part 10.5 would add it. The apply function in `lib/aiChat.ts` and the `applyUpdate` handler in `KanbanBoard.tsx` both have a `TODO` noting this gap.

### Success Criteria
- [x] Chat sidebar visible and accessible
- [x] Messages send and receive correctly
- [x] Conversation history maintained
- [x] AI response message displays
- [x] Kanban updates triggered by AI are applied
- [x] UI refreshes when AI updates cards
- [x] Sidebar styling matches brand
- [x] Sidebar responsive on mobile
- [x] All chat tests pass
- [x] No console errors
- [x] Smooth animations on updates

---

## Overall Project Success Criteria

- [ ] All 10 parts completed and tested
- [ ] Docker image builds and runs successfully
- [ ] App runs locally with start script on Mac, Linux, Windows
- [ ] User can sign in with "user"/"password"
- [ ] Full Kanban board functionality (rename, add, delete, drag)
- [ ] All operations persist to SQLite database
- [ ] AI can access Kanban context
- [ ] AI can suggest and apply Kanban updates
- [ ] Chat sidebar fully functional
- [ ] All unit and integration tests pass
- [ ] No console errors or warnings
- [ ] Styling matches brand colors throughout
- [ ] Performance acceptable (page loads < 2s, API calls < 5s)

---

## Notes for Implementation

- Keep code simple and focused; avoid over-engineering
- Follow the coding standards in AGENTS.md (latest library versions, idiomatic code)
- Identify root causes before fixing issues
- Each part should be reviewable and testable independently
- Stop for user approval at the end of each part before proceeding
