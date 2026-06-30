# KIT — Ksquare Intelligent Testing
## Complete Project Description & File Separation Guide

---

## 1. What Is This Project?

**KIT (Ksquare Intelligent Testing)** is an enterprise-grade, AI-powered QA (Quality Assurance) management platform built by The KSquare Group.

It helps software teams:
- Manage test cases, test suites, and test execution
- Generate test cases automatically using AI (GPT-4o)
- Validate UI designs (Figma vs Live App) using AI vision
- Sync with JIRA to auto-generate tests from user stories
- Run live browser tests using Playwright
- Triage failed tests using AI root-cause analysis
- Self-heal broken test selectors using AI suggestions
- Score release readiness and project risk automatically

---

## 2. Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | React 18 + TypeScript | User interface in the browser |
| **Frontend Build** | Vite 7 | Fast bundler and dev server |
| **Frontend Styling** | Tailwind CSS + shadcn/ui | Component library and styles |
| **Frontend State** | TanStack Query v5 | API data fetching and caching |
| **Frontend Routing** | Wouter | Lightweight client-side routing |
| **Frontend Forms** | React Hook Form + Zod | Form handling and validation |
| **BFF Server** | Express 5 + Node.js | Serves frontend, proxies API calls |
| **API Backend** | Python FastAPI + uvicorn | All business logic and AI agents |
| **Database** | PostgreSQL 14+ | Persistent data storage |
| **ORM (Python)** | SQLAlchemy | Python database access layer |
| **ORM (Node.js)** | Drizzle ORM | Node.js database schema/migrations |
| **AI / LLM** | OpenAI GPT-4o, GPT-4.1 | Test generation, triage, healing |
| **Browser Automation** | Playwright | Live test execution |
| **JIRA Integration** | JIRA Cloud REST API | Sprint/story sync |

---

## 3. Why Files Are Separated: Frontend vs Backend

### The Core Principle

The project is divided based on **where the code runs**:

```
Does this code run in the USER'S BROWSER?  →  Frontend/
Does this code run on the SERVER MACHINE?  →  Backend/
```

This separation is not just organizational — it is technically necessary:

| Reason | Explanation |
|--------|-------------|
| **Security** | Backend code accesses secrets (API keys, DB passwords). If mixed with frontend, those secrets would be bundled into JavaScript files that anyone can download. |
| **Environment** | Frontend code runs in a browser (no file system, no database access). Backend code runs in Node.js/Python (no DOM, no window object). |
| **Build Process** | Frontend is compiled by Vite into static HTML/CSS/JS files. Backend is run directly by Node.js and Python. They need separate build pipelines. |
| **Deployment** | Frontend files are served as static assets. Backend runs as a long-lived server process. These deploy differently. |

---

## 4. Detailed File Separation Explanation

### FRONTEND/ — Why these files are here

```
Frontend/
└── client/
    ├── index.html
    ├── public/
    │   ├── favicon.png
    │   └── images/kit-logo.png
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── pages/
        ├── components/
        ├── hooks/
        ├── lib/
        └── types/
```

**`index.html`**
The entry point of the React app. The browser loads this file first. It contains a single `<div id="root">` where React mounts the entire application.
→ *Frontend because: browsers load HTML files.*

**`src/main.tsx`**
Creates the React root and renders `<App />` into the DOM.
→ *Frontend because: uses `document`, `ReactDOM` — browser-only APIs.*

**`src/App.tsx`**
Sets up the Router, Sidebar, Theme Provider, and wraps the app with TanStack Query provider.
→ *Frontend because: manages React component tree and client-side routing.*

**`src/pages/` (16 files)**
Each file is one screen/route of the application:

| Page File | What it shows |
|-----------|--------------|
| `dashboard.tsx` | Main landing with key metrics and stats |
| `domains.tsx` | List of all testing domains |
| `domain-detail.tsx` | Single domain with its projects |
| `projects.tsx` | All projects across domains |
| `project-detail.tsx` | Project stats, apps, test suites |
| `applications.tsx` | All applications under test |
| `application-detail.tsx` | Single application details |
| `test-suites.tsx` | All test suites |
| `test-suite-detail.tsx` | Test suite with AI chat and test cases |
| `design-validation.tsx` | List of design validations |
| `design-validation-detail.tsx` | Figma vs App comparison with AI analysis |
| `sprint-issues.tsx` | JIRA sprint issues list |
| `story-test-case.tsx` | JIRA story with auto-generated test cases |
| `self-healing.tsx` | AI-suggested fixes for failing tests |
| `production-defects.tsx` | Production defects by project |
| `release-readiness.tsx` | Release risk and readiness scoring |
| `search-page.tsx` | Global search across all entities |
| `settings.tsx` | Application settings |
| `not-found.tsx` | 404 error page |

→ *Frontend because: these are React components — they render HTML in the browser and call backend APIs over HTTP.*

**`src/components/`**
Reusable UI building blocks:
- `app-sidebar.tsx` — The left navigation panel with all menu links
- `theme-provider.tsx` — Manages dark/light mode state
- `risk-gauge.tsx` — Visual gauge showing risk percentage
- `log-viewer.tsx` — Real-time test execution log display
- `triage-card.tsx` — Card showing AI failure analysis
- `status-badge.tsx` — Color-coded status indicators
- `ui/` — 52 shadcn/ui components (Button, Dialog, Table, Select, etc.)

→ *Frontend because: all React components that produce HTML output for the browser.*

**`src/hooks/`**
- `use-mobile.tsx` — Detects if the user is on a mobile screen
- `use-toast.ts` — Shows notification toasts

→ *Frontend because: React hooks only work inside React components running in the browser.*

**`src/lib/`**
- `queryClient.ts` — Configures TanStack Query (how long to cache API responses, retry logic)
- `utils.ts` — Helper: `cn()` function to merge Tailwind CSS class names

→ *Frontend because: TanStack Query manages browser-side API cache state.*

**`src/types/index.ts`**
TypeScript interfaces for all data shapes (Domain, Project, TestCase, TestRun, etc.)
→ *Frontend because: these are compile-time types used by frontend components.*

---

### BACKEND/ — Why these files are here

#### `Backend/server/` — The Express BFF (Backend-for-Frontend)

```
Backend/server/
├── index.ts
├── routes.ts
├── vite.ts
├── static.ts
└── storage.ts
```

**What is a BFF?**
A "Backend for Frontend" is a thin server layer that sits between the browser and the real API. Its job is:
1. Serve the React app files to the browser
2. Forward all `/api/*` requests to the Python backend
3. Handle session/authentication middleware

**`index.ts`**
Entry point for the Node.js server. Creates the Express app, sets up middleware (JSON parsing, URL encoding, request logging), and starts listening on port 5000.
→ *Backend because: uses `http`, `express` — Node.js server modules unavailable in browsers.*

**`routes.ts`**
Does two critical things:
1. Spawns the Python uvicorn process automatically when the server starts
2. Sets up a proxy so every `/api/*` and `/uploads/*` request is forwarded to FastAPI on port 8000

→ *Backend because: uses `child_process.spawn` to start Python — a Node.js-only API.*

**`vite.ts`**
In development mode, loads the Vite dev server as middleware so React hot-module-reload (HMR) works through the same Express port.
→ *Backend because: runs on the server, not in the browser.*

**`static.ts`**
In production mode, serves the built React files from `dist/public/` as static assets.
→ *Backend because: uses `express.static` — a server-side file serving mechanism.*

---

#### `Backend/server_py/` — The Python FastAPI Service

```
Backend/server_py/
├── main.py
├── database.py
├── models/        (13 files)
├── routes/        (16 files)
└── services/      (5 files)
```

**Why Python instead of Node.js for the API?**
Python has the best ecosystem for:
- AI/ML libraries (OpenAI SDK, LangChain)
- Browser automation (Playwright Python)
- Data processing (Pandas, SQLAlchemy)

**`main.py`**
The FastAPI application entry. Registers all 16 route modules, sets up CORS middleware, and seeds initial data into the database on startup.
→ *Backend because: database access, secret key usage, server-only operations.*

**`database.py`**
Creates the SQLAlchemy database engine and session factory using `DATABASE_URL` from environment variables.
→ *Backend because: direct database connection — must never run in a browser.*

**`models/` — Database Models (13 files)**

Each file defines a database table:

| Model File | Database Table | What it stores |
|-----------|---------------|----------------|
| `domain.py` | domains | Top-level org units (e.g. "Banking", "E-Commerce") |
| `project.py` | projects | Projects within a domain (e.g. "Mobile App v2") |
| `application.py` | applications | Apps under test (web URL, mobile, API) |
| `test_suite.py` | test_suites, test_cases | Groups of related test cases |
| `jira_connection.py` | jira_connections | JIRA API credentials per project |
| `design_validation.py` | design_validations | Figma vs App comparison sessions |
| `production_defect.py` | production_defects | Known production bugs per project |
| `test_run.py` | test_runs | Each time a test was executed |
| `test_run_triage.py` | test_run_triages | AI classification of why a test failed |
| `release_risk.py` | release_risks | Calculated risk score per release |
| `project_risk_config.py` | project_risk_configs | Risk threshold settings per project |
| `healing_proposal.py` | healing_proposals | AI-suggested selector fixes |

→ *Backend because: these map to real database tables — only the server can access the database.*

**`routes/` — API Endpoints (16 files)**

Each file handles HTTP requests for one feature area:

| Route File | API Prefix | What it handles |
|-----------|-----------|----------------|
| `domains.py` | `/api/domains` | Create, read, update, delete domains |
| `projects.py` | `/api/projects` | CRUD for projects |
| `applications.py` | `/api/applications` | CRUD for applications |
| `test_suites.py` | `/api/test-suites` | CRUD for test suites |
| `test_cases.py` | `/api/test-cases` | CRUD for test cases (Gherkin scripts) |
| `chat.py` | `/api/chat` | AI chat to generate test cases (GPT-4o) |
| `test_execution.py` | `/api/execute` | Run tests live with Playwright + SSE stream |
| `design_validation.py` | `/api/design-validation` | Compare Figma designs with live app screenshots |
| `search.py` | `/api/search` | Full-text search across all entities |
| `analytics.py` | `/api/analytics` | Dashboard metrics and statistics |
| `jira.py` | `/api/jira` | Sync JIRA sprints, stories, epics |
| `jira_connections.py` | `/api/jira-connections` | Manage JIRA API credentials |
| `triage.py` | `/api/triage` | AI root-cause analysis of test failures |
| `healing.py` | `/api/healing` | AI self-healing selector proposals |
| `risk.py` | `/api/risk` | Release risk scoring |
| `defects.py` | `/api/defects` | Production defect tracking |

→ *Backend because: all routes access the database, call OpenAI API, or run Playwright — none of which are possible from the browser.*

**`services/` — AI and Business Logic (5 files)**

| Service File | What it does |
|-------------|-------------|
| `journey_executor.py` | Controls a real Chrome browser via Playwright. Parses Gherkin test scripts step by step and executes them. Streams live screenshots and logs back to the frontend via Server-Sent Events (SSE). |
| `failure_triage.py` | Takes a failed test's error message + screenshot and sends it to GPT-4o to classify WHY it failed (selector broken, page changed, timing issue, auth failure, etc.) |
| `healing_governance.py` | Reviews AI-suggested selector fixes and applies governance rules before accepting a self-healing proposal. |
| `risk_engine.py` | Calculates a 0-100 risk score for a project release based on test pass rates, open defects, design validation failures, and custom thresholds. |
| `regression_service.py` | Manages which test cases should be included in regression test runs. |

→ *Backend because: these use Playwright (controls a real browser on the server), OpenAI (requires secret API key), and SQLAlchemy (database access).*

---

### Root Level Files — Why They Stay at the Root

These files are NOT inside `Frontend/` or `Backend/` because build tools, package managers, and language runtimes look for their config files in the **project root directory** by default.

| File | Tool that reads it | Why it must be at root |
|------|-------------------|----------------------|
| `package.json` | npm | npm always looks in the current directory |
| `tsconfig.json` | TypeScript (`tsc`) | TypeScript compiler reads from CWD |
| `vite.config.ts` | Vite | Vite resolves config from CWD |
| `tailwind.config.ts` | Tailwind CSS | PostCSS/Tailwind discovers config from CWD |
| `postcss.config.js` | PostCSS | PostCSS reads from CWD |
| `components.json` | shadcn/ui CLI | shadcn CLI reads from project root |
| `drizzle.config.ts` | drizzle-kit | drizzle-kit reads from CWD |
| `pyproject.toml` | pip / uv | Python package manager reads from project root |
| `.env` | dotenv | Loaded at process start from CWD |

**`shared/`** stays at root because it contains TypeScript types used by BOTH the frontend (`Frontend/client/`) AND the backend (`Backend/server/`). Putting it in either folder would force the other to reach across with a messy relative path.

**`script/`** stays at root because the build script (`script/build.ts`) is run via `npm run build` from root and orchestrates both the Vite (frontend) and esbuild (backend) builds together.

---

## 5. How Data Flows Through the System

```
┌─────────────────────────────────────────────────────────┐
│                    USER'S BROWSER                        │
│                                                          │
│   React SPA (Frontend/client/)                           │
│   - Renders pages and components                         │
│   - Makes fetch() calls to /api/*                        │
└────────────────────┬────────────────────────────────────┘
                     │ HTTP requests to port 5000
                     ▼
┌─────────────────────────────────────────────────────────┐
│              EXPRESS BFF (Backend/server/)               │
│                                                          │
│   - Serves React HTML/JS/CSS files                       │
│   - Forwards /api/* → Python on port 8000               │
│   - Handles sessions and auth middleware                 │
└────────────────────┬────────────────────────────────────┘
                     │ Proxy forward
                     ▼
┌─────────────────────────────────────────────────────────┐
│           PYTHON FASTAPI (Backend/server_py/)            │
│                                                          │
│   - Processes all business logic                         │
│   - Queries PostgreSQL database                          │
│   - Calls OpenAI for AI features                         │
│   - Controls Playwright for test execution               │
│   - Returns JSON responses                               │
└─────────────┬───────────────────┬───────────────────────┘
              │                   │
              ▼                   ▼
    ┌──────────────┐    ┌──────────────────┐
    │  PostgreSQL  │    │   OpenAI API     │
    │  Database    │    │  (GPT-4o, etc.)  │
    └──────────────┘    └──────────────────┘
```

---

## 6. Key Features Explained

### AI Test Generation
When a user opens a Test Suite and clicks "Generate Tests", the frontend sends the test suite context (application URL, domain, description) to `/api/chat`. FastAPI calls GPT-4o with a carefully crafted prompt, which returns Gherkin-format test scripts. These are saved as TestCase records in the database.

### Live Test Execution
When a user clicks "Run Test", the frontend opens an EventSource (SSE connection) to `/api/execute/{test_case_id}`. FastAPI's `journey_executor.py` launches a real Chrome browser using Playwright, parses the Gherkin steps, executes them one by one, and streams live screenshots + step results back to the browser in real time.

### Design Validation
When comparing a Figma design to a live app, FastAPI takes a screenshot of the live app using Playwright, then sends both images (Figma + screenshot) to GPT-4o's vision model. The AI compares them across multiple dimensions: colors, spacing, typography, components, icons, and UX flow. Results are scored and displayed in the frontend.

### Self-Healing Tests
When a test fails with a "selector not found" error, the triage system detects this and creates a HealingProposal. GPT-4o analyzes the page DOM and the broken selector to suggest a replacement. The developer can review and accept the suggestion, which automatically updates the test case.

### JIRA Integration
When a project is connected to JIRA, KIT fetches sprint stories via the JIRA REST API. For each story, GPT-4o reads the acceptance criteria and generates relevant test cases. These are stored and can be run directly from the Story Test Case page.

---

## 7. Project Folder Structure (Complete)

```
Kit-appV1/
│
├── Frontend/                          ← BROWSER CODE
│   └── client/
│       ├── index.html                 ← Browser entry point
│       ├── public/
│       │   ├── favicon.png
│       │   └── images/kit-logo.png
│       └── src/
│           ├── main.tsx               ← React bootstrap
│           ├── App.tsx                ← Root component + router
│           ├── index.css              ← Global CSS variables (dark/light theme)
│           ├── pages/                 ← 16 route-level screens
│           │   ├── dashboard.tsx
│           │   ├── domains.tsx
│           │   ├── domain-detail.tsx
│           │   ├── projects.tsx
│           │   ├── project-detail.tsx
│           │   ├── applications.tsx
│           │   ├── application-detail.tsx
│           │   ├── test-suites.tsx
│           │   ├── test-suite-detail.tsx
│           │   ├── design-validation.tsx
│           │   ├── design-validation-detail.tsx
│           │   ├── sprint-issues.tsx
│           │   ├── story-test-case.tsx
│           │   ├── self-healing.tsx
│           │   ├── production-defects.tsx
│           │   ├── release-readiness.tsx
│           │   ├── search-page.tsx
│           │   ├── settings.tsx
│           │   └── not-found.tsx
│           ├── components/
│           │   ├── app-sidebar.tsx    ← Left navigation menu
│           │   ├── theme-provider.tsx ← Dark/light mode context
│           │   ├── theme-toggle.tsx   ← Toggle button
│           │   ├── risk-gauge.tsx     ← Risk visualization
│           │   ├── log-viewer.tsx     ← Test execution logs
│           │   ├── triage-card.tsx    ← AI failure card
│           │   ├── status-badge.tsx   ← Status colors
│           │   └── ui/                ← 52 shadcn/ui components
│           │       ├── button.tsx
│           │       ├── card.tsx
│           │       ├── dialog.tsx
│           │       ├── table.tsx
│           │       ├── select.tsx
│           │       └── ... (47 more)
│           ├── hooks/
│           │   ├── use-mobile.tsx
│           │   └── use-toast.ts
│           ├── lib/
│           │   ├── queryClient.ts
│           │   └── utils.ts
│           └── types/
│               └── index.ts
│
├── Backend/                           ← SERVER CODE
│   ├── server/                        ← Express BFF (Node.js)
│   │   ├── index.ts                   ← HTTP server entry point
│   │   ├── routes.ts                  ← Starts Python + proxy setup
│   │   ├── vite.ts                    ← Vite dev middleware
│   │   └── static.ts                  ← Production static file server
│   │
│   └── server_py/                     ← FastAPI Service (Python)
│       ├── main.py                    ← FastAPI app + route registration
│       ├── database.py                ← SQLAlchemy engine setup
│       ├── __init__.py
│       ├── models/                    ← 13 database table definitions
│       │   ├── domain.py
│       │   ├── project.py
│       │   ├── application.py
│       │   ├── test_suite.py
│       │   ├── jira_connection.py
│       │   ├── design_validation.py
│       │   ├── production_defect.py
│       │   ├── test_run.py
│       │   ├── test_run_triage.py
│       │   ├── release_risk.py
│       │   ├── project_risk_config.py
│       │   └── healing_proposal.py
│       ├── routes/                    ← 16 API endpoint modules
│       │   ├── domains.py
│       │   ├── projects.py
│       │   ├── applications.py
│       │   ├── test_suites.py
│       │   ├── test_cases.py
│       │   ├── chat.py
│       │   ├── test_execution.py
│       │   ├── design_validation.py
│       │   ├── search.py
│       │   ├── analytics.py
│       │   ├── jira.py
│       │   ├── jira_connections.py
│       │   ├── triage.py
│       │   ├── healing.py
│       │   ├── risk.py
│       │   └── defects.py
│       └── services/                  ← AI + business logic
│           ├── journey_executor.py    ← Live Playwright test runner
│           ├── failure_triage.py      ← AI failure classifier
│           ├── healing_governance.py  ← Self-heal rules engine
│           ├── risk_engine.py         ← Risk score calculator
│           └── regression_service.py  ← Regression suite manager
│
├── shared/                            ← SHARED (used by both sides)
│   └── schema.ts                      ← Drizzle ORM schema + Zod types
│
├── script/                            ← BUILD TOOLS
│   └── build.ts                       ← Runs Vite + esbuild for production
│
├── vite.config.ts                     ← Vite build config
├── tailwind.config.ts                 ← Tailwind CSS theme
├── postcss.config.js                  ← PostCSS config
├── tsconfig.json                      ← TypeScript compiler config
├── drizzle.config.ts                  ← Drizzle ORM + DB connection
├── components.json                    ← shadcn/ui CLI config
├── package.json                       ← Node.js deps + npm scripts
├── pyproject.toml                     ← Python deps config
├── uv.lock                            ← Python lockfile
├── .env                               ← Environment variables (secrets)
├── .gitignore
├── PROJECT_STRUCTURE.md               ← Quick structure + run guide
└── DESCRIPTION.md                     ← This file
```

---

## 8. Environment Variables Explained

| Variable | Required | Purpose |
|----------|----------|---------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `OPENAI_API_KEY` | Yes | Enables all AI features (test gen, triage, healing, design validation) |
| `SESSION_SECRET` | Yes | Signs Express session cookies |
| `PORT` | No (default 5000) | Port for the Express server |
| `PY_API_PORT` | No (default 8000) | Port for FastAPI |
| `JIRA_API_TOKEN` | Optional | Enables JIRA sprint/story sync |

---

## 9. How to Run (Summary)

```bash
# 1. Create Python virtual environment
python -m venv .venv

# 2. Activate it (Windows)
.venv\Scripts\activate

# 3. Install Python packages
pip install fastapi uvicorn sqlalchemy psycopg2-binary openai playwright python-dotenv pydantic httpx python-multipart
playwright install chromium

# 4. Install Node.js packages
npm install

# 5. Create database tables
npm run db:push

# 6. Start everything
npm run dev
```

Open **http://localhost:5000** in your browser.

> `npm run dev` automatically starts both the Node.js server AND the Python FastAPI — you do not need to start them separately.
