# KIT — Docker Setup Guide

## Container Architecture

```
┌─────────────────────────────────────────────────┐
│  docker-compose.yml                              │
│                                                  │
│  ┌─────────────┐   ┌──────────────┐             │
│  │  postgres   │   │  python-api  │             │
│  │  port 5432  │◄──│  port 8000   │             │
│  └─────────────┘   └──────┬───────┘             │
│                           │ proxied              │
│                    ┌──────▼───────┐             │
│                    │   node-app   │             │
│                    │  port 5000   │◄── Browser  │
│                    └──────────────┘             │
└─────────────────────────────────────────────────┘
```

| Container | Image | Port | Purpose |
|-----------|-------|------|---------|
| `kit_postgres` | postgres:14-alpine | 5432 | PostgreSQL database |
| `kit_python_api` | Dockerfile.python | 8000 | FastAPI + AI + Playwright |
| `kit_node_app` | Dockerfile.node | 5000 | Express + built React SPA |

---

## Files Created

| File | Purpose |
|------|---------|
| `Dockerfile.node` | Builds React with Vite, bundles Express with esbuild |
| `Dockerfile.python` | Installs FastAPI, Playwright, Chromium |
| `docker-compose.yml` | Wires the 3 containers together |
| `docker-entrypoint.sh` | Runs DB migrations then starts Node server |
| `.dockerignore` | Excludes node_modules, .venv, dist from build context |

---

## Prerequisites

Install Docker Desktop:
- Download from https://www.docker.com/products/docker-desktop
- Start Docker Desktop before running any commands

---

## Step-by-Step: Run with Docker

### Step 1 — Create a `.env` file at the project root

```env
OPENAI_API_KEY=sk-proj-your-key-here
SESSION_SECRET=any-random-string-here
```

> The `DATABASE_URL` is set automatically inside docker-compose (points to the `postgres` container).

---

### Step 2 — Build and start all containers

```bash
docker compose up --build
```

This will:
1. Build the Node.js image (installs npm deps + builds React + Express)
2. Build the Python image (installs FastAPI + Playwright + Chromium)
3. Pull the PostgreSQL image
4. Start all 3 containers in the correct order
5. Run database migrations automatically on first start

> First build takes **5–10 minutes** (Playwright downloads Chromium).
> Subsequent starts are fast.

---

### Step 3 — Open the app

```
http://localhost:5000
```

---

## Common Commands

```bash
# Start all containers (background)
docker compose up -d

# Start and see logs
docker compose up

# Stop all containers
docker compose down

# Stop and delete all data (database wiped)
docker compose down -v

# Rebuild after code changes
docker compose up --build

# View logs of a specific container
docker compose logs python-api
docker compose logs node-app
docker compose logs postgres

# Open a shell inside a container
docker compose exec python-api bash
docker compose exec node-app sh
docker compose exec postgres psql -U kituser -d kit_db
```

---

## Rebuild After Code Changes

If you change source files, rebuild the affected image:

```bash
# Rebuild everything
docker compose up --build

# Rebuild only the Node.js container (frontend/backend changes)
docker compose up --build node-app

# Rebuild only the Python container (API changes)
docker compose up --build python-api
```

---

## Project Structure for Docker

```
Kit-appV1/
├── Dockerfile.node          ← Builds the Node.js container
├── Dockerfile.python        ← Builds the Python container
├── docker-compose.yml       ← Orchestrates all 3 containers
├── docker-entrypoint.sh     ← Startup script (db:push → node server)
├── .dockerignore            ← Files excluded from Docker build context
├── Frontend/                ← Copied into Node image for Vite build
├── Backend/
│   ├── server/              ← Copied into Node image for esbuild
│   └── server_py/           ← Copied into Python image
└── shared/                  ← Copied into both images
```

---

## Environment Variables

| Variable | Set in | Value in Docker |
|----------|--------|----------------|
| `DATABASE_URL` | docker-compose.yml | points to `postgres` container |
| `PY_API_URL` | docker-compose.yml | `http://python-api:8000` |
| `DOCKER_MODE` | docker-compose.yml | `true` (skips auto-spawn of Python) |
| `OPENAI_API_KEY` | your `.env` file | your actual key |
| `SESSION_SECRET` | your `.env` file | any random string |

---

## Troubleshooting

**Port already in use:**
```bash
# Find what's using port 5000
netstat -ano | findstr :5000     # Windows
lsof -i :5000                    # Mac/Linux
```

**Database connection error:**
```bash
# Check postgres is healthy
docker compose ps
# Wait for postgres to show "healthy" then restart node-app
docker compose restart node-app
```

**Python API not responding:**
```bash
docker compose logs python-api
```

**Reset everything and start fresh:**
```bash
docker compose down -v
docker compose up --build
```
