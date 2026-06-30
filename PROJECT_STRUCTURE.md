# KIT — Project Structure

**KIT (Ksquare Intelligent Testing)** is an AI-powered QA management platform.
This document explains how the codebase is organized and how to run the project.

---

## Why Files Are Separated This Way

The project is split into two top-level source folders based on where code executes:

### `Frontend/` — Runs in the Browser
Contains everything that becomes the React single-page application delivered to the user's browser. This code is compiled by Vite and has no access to databases, secrets, or server APIs directly — it only calls the backend over HTTP.

```
Frontend/
└── client/
    ├── src/
    │   ├── pages/          # 16 route-level views (Dashboard, Test Suites, JIRA, etc.)
    │   ├── components/     # 60+ UI components (shadcn/ui primitives + custom)
    │   ├── hooks/          # React hooks (mobile detection, toast notifications)
    │   ├── lib/            # Utilities: TanStack Query client, classname helpers
    │   └── types/          # Shared TypeScript type definitions
    ├── public/             # Static assets (logo, favicon)
    └── index.html          # HTML entry point
```

**Why here:** All React/TypeScript UI code belongs in `Frontend/` because it is only meaningful in the browser. Keeping it separate from server code prevents accidental imports of Node.js-only modules (like `fs`, `path`, `child_process`) into browser bundles.

---

### `Backend/` — Runs on the Server
Contains everything that executes on the server: the Express BFF (Backend-for-Frontend) that serves and proxies requests, and the Python FastAPI service that holds all business logic, AI agents, and database access.

```
Backend/
├── server/                 # Express BFF (Node.js / TypeScript)
│   ├── index.ts            # HTTP server entry point
│   ├── routes.ts           # Starts Python backend; proxies /api/* and /uploads/* to FastAPI
│   ├── vite.ts             # Vite dev-server middleware (development only)
│   └── static.ts           # Serves built React app in production
│
└── server_py/              # FastAPI service (Python)
    ├── main.py             # FastAPI app setup and route registration
    ├── database.py         # SQLAlchemy engine and session factory
    ├── models/             # 13 SQLAlchemy ORM models (Domain, Project, TestCase, etc.)
    ├── routes/             # 16 API endpoint modules
    └── services/           # AI/business services (Playwright executor, triage, risk engine)
```

**Why here:** Server code must stay separate from frontend code because:
1. It contains secrets (API keys, DB credentials) that must never be bundled into the browser.
2. It uses Node.js and Python APIs unavailable in browsers (`fs`, `subprocess`, `sqlalchemy`).
3. The Express server is the sole entry point — it serves the frontend build AND proxies API calls, acting as the glue between the two layers.

---

### Root-level Files — Shared Configuration
Build tools, package managers, and language toolchains look for their config files in the project root. These files are kept at root (not inside `Frontend/` or `Backend/`) so they are discovered automatically.

| File | Purpose | Why at root |
|------|---------|-------------|
| `package.json` | Node.js dependencies & npm scripts | npm requires this at root |
| `tsconfig.json` | TypeScript compiler options | `tsc` looks here by default |
| `vite.config.ts` | Vite build config (points to `Frontend/client`) | Vite resolves from CWD |
| `tailwind.config.ts` | Tailwind CSS theme & content paths | PostCSS/Tailwind discovers from CWD |
| `postcss.config.js` | PostCSS plugin config | Vite resolves from CWD |
| `components.json` | shadcn/ui CLI configuration | shadcn CLI reads from project root |
| `drizzle.config.ts` | Drizzle ORM schema & DB connection | `drizzle-kit` reads from CWD |
| `pyproject.toml` | Python dependencies (uv/pip) | Python tooling reads from project root |
| `shared/` | TypeScript types shared between client and server | Imported by both `Frontend/` and `Backend/` via `@shared/*` alias |
| `script/` | Build scripts (Vite + esbuild bundling) | Run from root via `npm run build` |
| `.env` | Environment variables | Read at process start from root |

---

## Directory Tree Overview

```
Kit-appV1/
├── Frontend/                   ← Browser-side React application
│   └── client/
│       ├── src/
│       │   ├── pages/
│       │   ├── components/
│       │   │   └── ui/         # 52 shadcn/ui components
│       │   ├── hooks/
│       │   ├── lib/
│       │   └── types/
│       ├── public/
│       └── index.html
│
├── Backend/                    ← Server-side Node.js + Python
│   ├── server/                 # Express BFF (TypeScript)
│   │   ├── index.ts
│   │   ├── routes.ts
│   │   ├── vite.ts
│   │   └── static.ts
│   └── server_py/              # FastAPI service (Python)
│       ├── main.py
│       ├── database.py
│       ├── models/
│       ├── routes/
│       └── services/
│
├── shared/                     ← TypeScript types used by both sides
│   └── schema.ts               # Drizzle ORM schema + Zod types
│
├── script/                     ← Build scripts
│   └── build.ts                # Runs Vite (client) + esbuild (server)
│
├── vite.config.ts              ← Vite config (root = Frontend/client)
├── tailwind.config.ts          ← Tailwind config (scans Frontend/client)
├── postcss.config.js
├── tsconfig.json
├── drizzle.config.ts
├── components.json
├── package.json
├── pyproject.toml
├── uv.lock
└── .env
```

---

## How to Run the Project

### Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | 18+ | Runs Express server and build tools |
| Python | 3.11+ | Runs FastAPI backend |
| PostgreSQL | 14+ | Database |

---

### 1. Install Dependencies

**Node.js dependencies** (from project root):
```bash
npm install
```

**Python dependencies** (from project root):
```bash
# Using uv (recommended — fast)
uv sync

# OR using pip
python -m venv .venv
.venv/Scripts/pip install -e .      # Windows
.venv/bin/pip install -e .          # macOS/Linux
```

---

### 2. Configure Environment

Copy or create `.env` in the project root:
```env
DATABASE_URL=postgresql://user:password@localhost:5432/kit_db
OPENAI_API_KEY=sk-...
SESSION_SECRET=your-random-secret-here
JIRA_API_TOKEN=your-jira-token        # optional
```

---

### 3. Set Up the Database

```bash
npm run db:push
```

This pushes the Drizzle schema (`shared/schema.ts`) to your PostgreSQL database.

---

### 4. Start in Development Mode

A single command starts everything — the Express server launches the React dev server (with HMR) AND automatically spawns the Python FastAPI backend:

```bash
npm run dev
```

- React frontend: [http://localhost:5000](http://localhost:5000) (served via Vite middleware)
- Express BFF: port 5000
- Python FastAPI: port 8000 (internal, proxied via Express)

> **How it works in dev:** `npm run dev` starts `Backend/server/index.ts` via `tsx`. The Express server loads Vite middleware (from `Backend/server/vite.ts`) which serves the React app at `Frontend/client/`. Simultaneously `Backend/server/routes.ts` spawns `uvicorn` in the `Backend/` directory, making `server_py/` importable as a Python package.

---

### 5. Build for Production

```bash
npm run build
```

This runs `script/build.ts` which:
1. Runs Vite to bundle `Frontend/client/` → `dist/public/`
2. Runs esbuild to bundle `Backend/server/index.ts` → `dist/index.cjs`

---

### 6. Start in Production Mode

```bash
# Start the Python backend first
.venv/Scripts/python -m uvicorn server_py.main:app --host 127.0.0.1 --port 8000   # Windows
.venv/bin/python -m uvicorn server_py.main:app --host 127.0.0.1 --port 8000       # macOS/Linux
# Run from Backend/ directory so server_py is importable:
cd Backend && ../.venv/Scripts/python -m uvicorn server_py.main:app --host 127.0.0.1 --port 8000

# Then start the Node.js server (from project root)
npm run start
```

Or use the provided shell scripts:
```bash
./start.sh          # starts both servers together
./start_api.sh      # starts Python API only
```

---

### Available npm Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `npm run dev` | `tsx Backend/server/index.ts` | Development server with HMR |
| `npm run build` | `tsx script/build.ts` | Production build |
| `npm run start` | `node dist/index.cjs` | Start production server |
| `npm run check` | `tsc` | TypeScript type checking |
| `npm run db:push` | `drizzle-kit push` | Push DB schema changes |

---

## Architecture Overview

```
Browser
  │  HTTP requests
  ▼
Express BFF (Backend/server/)  port 5000
  │  /api/* and /uploads/*
  │  proxied to FastAPI
  ▼
FastAPI (Backend/server_py/)   port 8000
  │  SQLAlchemy ORM
  ▼
PostgreSQL Database
```

- The **Express BFF** is the only public-facing server. It serves the React SPA and proxies all `/api/*` calls to FastAPI.
- The **FastAPI service** handles all business logic: test management, AI chat, design validation, JIRA sync, Playwright test execution, and risk scoring.
- The **React SPA** (`Frontend/client/`) communicates exclusively through `fetch` calls to `/api/*` — it never talks directly to FastAPI.
