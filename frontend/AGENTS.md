# Frontend Architecture

## Overview

The frontend is a NextJS 16 + React 19 single-page application with a drag-and-drop Kanban board interface. It uses Tailwind CSS for styling and dnd-kit for drag-and-drop functionality.

## Tech Stack

- **Framework:** NextJS 16.1.6 with App Router
- **UI Library:** React 19.2.3
- **Styling:** Tailwind CSS 4, CSS variables for theming
- **Testing:** Vitest 3.2.4 (unit tests), Playwright 1.58.0 (e2e tests)
- **Component Library:** Testing Library
- **Drag & Drop:** dnd-kit 6.3.1 with sortable addon
- **Fonts:** Google Fonts (Manrope for body, Space Grotesk for display)

## Directory Structure

```
src/
├── app/
│   ├── layout.tsx       - Root layout, metadata, font setup
│   ├── page.tsx         - Home page, renders KanbanBoard
│   └── globals.css      - Global styles, CSS variables
├── components/
│   ├── KanbanBoard.tsx  - Main board container, drag-drop orchestration
│   ├── KanbanColumn.tsx - Column component with rename & add card
│   ├── KanbanCard.tsx   - Individual card with delete button
│   ├── KanbanCardPreview.tsx - Card display during drag
│   ├── NewCardForm.tsx  - Togglable form to add cards
│   └── *.test.tsx       - Component unit tests
├── lib/
│   ├── kanban.ts        - Data types, logic (moveCard, createId, initialData)
│   └── kanban.test.ts   - Logic unit tests
└── test/
    ├── setup.ts         - Vitest setup
    └── vitest.d.ts      - Type definitions
```

## Component Architecture

### KanbanBoard (Parent Container)
- **Role:** Master component, manages global board state
- **State:** `board` (BoardData), `activeCardId` (drag tracking)
- **Responsibilities:**
  - Initialize board with sample data
  - Orchestrate drag-and-drop via dnd-kit
  - Handle all mutations: rename column, add card, delete card, move card
  - Render columns with drag overlay
- **Testing:** 3 unit tests covering column rendering, rename, and add/delete card

### KanbanColumn (Column Component)
- **Role:** Represents a column in the Kanban
- **Props:** `column`, `cards`, `onRename`, `onAddCard`, `onDeleteCard`
- **Responsibilities:**
  - Display column title with editable input
  - Show card count badge
  - Render droppable zone for cards
  - Embed NewCardForm for card creation
  - Highlight on drag-over with yellow ring

### KanbanCard (Card Item)
- **Role:** Represents a single card
- **Props:** `card`, `onDelete`
- **Responsibilities:**
  - Display card title and details
  - Handle drag interaction via dnd-kit
  - Provide delete button
  - Show drag state with opacity and shadow changes

### NewCardForm (Form Component)
- **Role:** Collapsible form to create cards
- **Props:** `onAdd`
- **Responsibilities:**
  - Toggle between button and form views
  - Validate title (required, non-empty)
  - Reset form after submission

### KanbanCardPreview (Drag Preview)
- **Role:** Visual feedback during drag
- **Props:** `card`
- **Responsibilities:**
  - Display card content during drag with enhanced shadow

## Data Model

```typescript
type Card = {
  id: string;        // e.g., "card-12345abc"
  title: string;
  details: string;
};

type Column = {
  id: string;        // e.g., "col-backlog"
  title: string;
  cardIds: string[]; // References to cards
};

type BoardData = {
  columns: Column[];
  cards: Record<string, Card>;
};
```

## Key Logic

### moveCard() Function
- **Input:** columns, activeId (card or column), overId (card or column)
- **Output:** Updated columns array
- **Logic:**
  - Handles reordering within same column
  - Handles moving cards between columns
  - Handles dropping on empty zones
  - Returns unchanged columns if invalid

### createId() Function
- Generates unique IDs using random string + timestamp
- Prefixed by type: "card-", "col-"

## Styling Approach

- **CSS Variables** defined in globals.css:
  - `--navy-dark: #032147` (headings)
  - `--primary-blue: #209dd7` (links)
  - `--secondary-purple: #753991` (buttons)
  - `--accent-yellow: #ecad0a` (highlights)
  - `--gray-text: #888888` (labels)
- **Tailwind Classes** for layout and responsive design
- **Radial Gradients** for background effects
- **Shadow Variables** for depth

## Test Coverage

### Unit Tests (Vitest)
- **kanban.test.ts:** moveCard logic (3 tests)
  - Reorder within column
  - Move between columns
  - Drop to column end
- **KanbanBoard.test.tsx:** (3 tests)
  - Render 5 columns
  - Rename column
  - Add and delete card

### E2E Tests (Playwright)
- **kanban.spec.ts** (placeholder for full flow tests)

## Known Limitations & Tech Debt

1. **No Persistence:** All data is in-memory; page reload loses changes
2. **No Authentication:** Anyone can access the board
3. **No User Association:** Single hardcoded board for everyone
4. **No Backend:** Completely client-side demo
5. **No AI Chat:** Sidebar placeholder not implemented
6. **Limited E2E Tests:** Only basic flow coverage
7. **No Drag-to-Reorder Columns:** Only cards can be dragged

## Running Locally

```bash
# Install dependencies
npm install

# Development server
npm run dev

# Run unit tests
npm run test:unit

# Run unit tests in watch mode
npm run test:unit:watch

# Run e2e tests
npm run test:e2e

# Run all tests
npm run test:all

# Build for production
npm run build

# Start production server
npm start
```

## Configuration Files

- **tsconfig.json:** TypeScript configuration with path aliases
- **next.config.ts:** NextJS configuration
- **tailwind.config.ts:** Tailwind CSS setup
- **vitest.config.ts:** Unit test configuration
- **playwright.config.ts:** E2E test configuration
- **eslint.config.mjs:** Linting rules
