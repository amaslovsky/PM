# Backend Architecture

## Overview

The backend is a FastAPI application that serves the API and static files. It's containerized with Docker and uses Python 3.11 with the `uv` package manager for dependency management.

## Tech Stack

- **Framework:** FastAPI 0.115.0
- **Server:** Uvicorn 0.31.0 (ASGI server)
- **Python:** 3.11 (slim base image)
- **Package Manager:** uv
- **Environment:** python-dotenv for configuration
- **Containerization:** Docker

## Directory Structure

```
backend/
├── main.py              - FastAPI application entry point
├── requirements.txt     - Python dependencies
└── app/
    ├── __init__.py      - App package marker
    ├── auth.py          - MVP auth and JWT helpers
    ├── database.py      - SQLAlchemy engine/session setup
    ├── models.py        - SQLAlchemy ORM models
    ├── schemas.py       - Pydantic request/response models
    └── seed.py          - First-run MVP user and board seed data
```

## Current Routes

### GET /
Serves the compiled NextJS frontend when available. Falls back to a small HTML status page.

**Response:** HTML

### GET /api/health
Health check endpoint for monitoring and connectivity testing.

**Response:**
```json
{
  "status": "healthy",
  "service": "Kanban Studio API",
  "version": "0.1.0"
}
```

### POST /api/auth/login
Validates the MVP credentials (`user` / `password`) and returns a bearer token.

### POST /api/auth/logout
Protected route that acknowledges logout. Token disposal is handled by the frontend.

### GET /api/boards
Protected route that returns the signed-in user's boards.

### GET /api/boards/{board_id}
Protected route that returns the full board with ordered columns and cards.

### PUT /api/boards/{board_id}/columns/{column_id}
Protected route for renaming a column.

### POST /api/boards/{board_id}/columns/{column_id}/cards
Protected route for creating a card at the end of a column.

### PUT /api/boards/{board_id}/columns/{column_id}/cards/{card_id}
Protected route for updating a card title and details.

### DELETE /api/boards/{board_id}/columns/{column_id}/cards/{card_id}
Protected route for deleting a card and compacting positions.

### POST /api/boards/{board_id}/cards/move
Protected route for moving a card between columns or within a column.

## Configuration

- **Environment Variables:** Loaded from `.env` file using `python-dotenv`
- **Port:** 8000 (default, configurable via Dockerfile CMD)
- **Host:** 0.0.0.0 (accessible from outside container)
- **Database:** SQLite at `data/kanban.db` by default, or `DATABASE_URL` when set
- **JWT Secret:** `JWT_SECRET`, with a local development fallback

## Docker Setup

### Dockerfile Stages
1. **Base Image:** `python:3.11-slim`
2. **Dependency Installation:** Uses `uv pip install` for fast, deterministic dependency resolution
3. **Code Copy:** Backend code copied into container
4. **Frontend Copy:** Built NextJS static export copied into container
5. **Entrypoint:** Runs `uvicorn backend.main:app`

### Build and Run
```bash
# Build image
docker build -t kanban-studio:latest .

# Run container
docker run -d \
  --name kanban-studio \
  -p 8000:8000 \
  -v "$(pwd)/data:/app/data" \
  kanban-studio:latest
```

## Scripts

### start-mac.sh
- Builds Docker image
- Checks if container already running, stops it if so
- Starts new container
- Waits for service readiness
- Verifies health check endpoint
- Displays connection information

### stop-mac.sh
- Stops running container
- Removes container

### Linux / Windows equivalents
- `start-linux.sh` / `start-windows.bat`
- `stop-linux.sh` / `stop-windows.bat`

All scripts follow the same logic with platform-specific syntax.

## Development Workflow

### Local Testing
```bash
# Install dependencies
pip install -r backend/requirements.txt

# Run locally (without Docker)
python backend/main.py

# API will be available at http://localhost:8000
```

### Docker Testing
```bash
# Build and run with scripts
bash scripts/start-mac.sh    # macOS
bash scripts/start-linux.sh  # Linux
scripts\start-windows.bat    # Windows

# View logs
docker logs -f kanban-studio

# Stop container
bash scripts/stop-mac.sh     # macOS
bash scripts/stop-linux.sh   # Linux
scripts\stop-windows.bat     # Windows
```

## Future Additions (Planned in Later Parts)

- AI integration routes (POST /api/ai/chat)

## Dependencies

### Core
- **fastapi** - Web framework
- **uvicorn[standard]** - ASGI server with additional features
- **python-dotenv** - Environment variable management
- **SQLAlchemy** - SQLite ORM and session management
- **PyJWT** - Bearer token creation and validation
- **pytest** / **httpx** - Backend API tests

### Future Dependencies (to be added)
- alembic - Database migrations
- openai - OpenRouter API client
- passlib - Password hashing
