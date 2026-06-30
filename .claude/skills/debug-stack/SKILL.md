---
name: debug-stack
description: Diagnose KIT's three-layer architecture (React + Express BFF + FastAPI). Use for proxy returning HTML, FastAPI 500s, stale TanStack cache, missing tables, TS path aliases, or JIRA 401s.
---

# debug-stack

Diagnose and fix issues in KIT's three-layer architecture: React frontend → Express BFF (proxy) → FastAPI backend.

## Architecture reminder

```
Browser (port 5000)
  └── Express BFF (server/)
        ├── Vite dev middleware (serves React app)
        └── http-proxy-middleware → FastAPI (port 8000)
              └── SQLAlchemy → PostgreSQL
```

All `/api/**` and `/uploads/**` requests are proxied from Express to FastAPI. The BFF itself holds no business logic.

---

## Symptom: API call returns HTML instead of JSON

**Cause:** Express is intercepting the request instead of proxying it to FastAPI.

**Check:**
1. Is the FastAPI server running on port 8000?
   ```bash
   curl http://localhost:8000/api/health
   ```
2. Is the route registered in FastAPI?
   ```bash
   curl http://localhost:8000/api/<route>
   ```
3. Does the route start with `/api/`? (Required for proxy to trigger)

**Fix:** If FastAPI isn't running, start it:
```bash
./start_api.sh
# or: python -m uvicorn server_py.main:app --host 0.0.0.0 --port 8000
```

---

## Symptom: FastAPI 500 errors

**Check the FastAPI logs directly** (bypass the proxy):
```bash
curl -v http://localhost:8000/api/<route>
```

Common causes:
- **SQLAlchemy session error** — `db` session not closed properly; look for `with Session()` instead of `Depends(get_db)`
- **Missing env var** — `OPENAI_API_KEY` or `DATABASE_URL` not set
- **Import error on startup** — a model wasn't imported in `main.py` before `create_all()`
- **Pydantic v2 validation failure** — check that schemas use `model_config = ConfigDict(from_attributes=True)` not the old `class Config`

**Read the traceback** in FastAPI's stdout — it's verbose and usually points exactly to the problem.

---

## Symptom: React page shows stale data after mutation

**Cause:** TanStack Query cache not invalidated after a mutation.

**Fix:** In the `useMutation` `onSuccess` handler, invalidate the relevant query:
```tsx
import { useQueryClient } from "@tanstack/react-query";

const queryClient = useQueryClient();

const { mutate } = useMutation({
  mutationFn: ...,
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["/api/<resource>"] });
  },
});
```

Query keys in this project follow the API path convention: `queryKey: ["/api/domains"]`.

---

## Symptom: TypeScript errors on `@/` or `@shared/` imports

**Cause:** Path alias resolution broken.

**Check `tsconfig.json`:**
```json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["client/src/*"],
      "@shared/*": ["shared/*"]
    }
  }
}
```

**Check `vite.config.ts`:**
```typescript
resolve: {
  alias: {
    "@": path.resolve(__dirname, "client/src"),
    "@shared": path.resolve(__dirname, "shared"),
  },
}
```

Both must be in sync. After fixing, run `npm run check`.

---

## Symptom: Database table doesn't exist / column missing

**Cause:** SQLAlchemy model exists but wasn't imported before `create_all()`.

**Fix:**
1. Open `server_py/main.py`
2. Find the block of model imports (search for `from server_py.models`)
3. Add: `from server_py.models.<name> import <ModelClass>  # noqa: F401`
4. Restart FastAPI — `create_all()` runs on startup and creates missing tables

For missing columns on existing tables, add to `_run_migrations()`:
```python
conn.execute(text(
    "ALTER TABLE <table> ADD COLUMN IF NOT EXISTS <col> <type> DEFAULT <val>"
))
conn.commit()
```

---

## Symptom: Playwright test execution fails silently

**Check:**
- Are Playwright browsers installed? `python -m playwright install chromium`
- Is the app running on the expected URL? (execution service targets localhost by default)
- Check `server_py/services/test_execution.py` for the `BASE_URL` configuration

---

## Symptom: JIRA integration returns 401/403

**Check `.env`:**
```
JIRA_BASE_URL=https://<your-org>.atlassian.net
JIRA_EMAIL=<your-email>
JIRA_API_TOKEN=<token-from-atlassian-account-settings>
```

JIRA API tokens are per-user and expire. Generate a new one at `id.atlassian.com/manage-profile/security/api-tokens`.

---

## General debug workflow

1. **Isolate the layer** — test FastAPI directly with `curl localhost:8000/api/...` to bypass the proxy
2. **Check startup logs** — both Express and FastAPI log heavily on startup; look for `ERROR` or `WARNING`
3. **Check `.env`** — many silent failures are missing env vars
4. **TypeScript first** — run `npm run check` to rule out compile-time issues before chasing runtime bugs
5. **Restart order** — if both servers are running, restart FastAPI first, then the Express/Vite server
