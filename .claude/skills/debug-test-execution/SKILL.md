---
name: debug-test-execution
description: Diagnose a TestCase that failed (or silently passed with no actions) in KIT's live Playwright executor. Covers execution_log, screenshots, live SSE stream, and when to self-heal vs file bug.
---

# debug-test-execution

Diagnose a `TestCase` that failed (or "passed" but did nothing) when run through KIT's live Playwright executor.

## When to use

Symptoms:
- `case.status == "failed"` and the user wants to know why.
- The execution log says `PASSED` but `actions=0` or way fewer than scenarios suggest.
- The live SSE stream stopped mid-scenario.
- The screenshots gallery is empty.

For broader stack issues (Express 404, FastAPI 500, etc.) use `debug-stack.md` instead — this skill is specifically for **execution-time** failures.

---

## What the executor produces

After `POST /api/test-execution/<case_id>/execute` runs, these fields on the `TestCase` row hold the forensic evidence:

| Field | Contents |
|---|---|
| `execution_result` | `passed` / `failed` |
| `execution_log` | Per-scenario block: `SCENARIO 1/4: <name>` header, action-by-action trace, `Result: PASSED|FAILED (N steps, M errors)` footer |
| `playwright_code` | The offline TS that would run the same flow — read this to see what the generator thought it was doing |
| `gherkin_script` | The input the parser saw |
| `self_healing_log` | Populated only if `/self-heal` was invoked |

Screenshots are on disk under `uploads/test-screenshots/<case_id>/`. Both per-step (`app_live/`) and per-scenario images land there.

The live SSE channel is at `GET /api/test-execution/<case_id>/live` — it's only useful while a run is in progress.

---

## Diagnostic ladder

Work top-down. The first failed check is almost always the root cause.

### 1. Did the parser produce actions?

```python
from server_py.routes.test_execution import _split_gherkin_scenarios, _parse_gherkin_to_actions
case = db.query(TestCase).get("<case_id>")
for s in _split_gherkin_scenarios(case.gherkin_script):
    print(len(_parse_gherkin_to_actions(s)), s.splitlines()[0])
```

If any scenario shows `0` or `1` action, the Gherkin doesn't match the parser's regexes. Fix the Gherkin per `gherkin-authoring.md`, or — if the wording is what you want — extend the parser via `add-test-action.md`. Re-running self-heal won't help here.

### 2. Is `gherkin_approved == "yes"`?

`execute_playwright` rejects the request with `400` if not. The frontend should show this, but a manual API call won't.

### 3. Does the executor know how to act on what the parser produced?

Read `execution_log` for lines like `Unknown action: foo` or `Not found: <target>`. Two common causes:

- **Parser emitted an `action` the live executor doesn't dispatch.** Search `_execute_live_browser` for the action name. If absent, that's the bug — every parser action needs a matching branch.
- **`_find_element` couldn't resolve the target.** The log will say `Not found: "Phone"`. Re-crawl the live page (`_crawl_page_sync(app_url)`) and confirm a matching label/name/text exists. If the real field is `"Best Contact Number"`, either fix the Gherkin manually or run `/self-heal` which re-crawls and rewrites against real labels.

### 4. Did the page even load?

In the log, the first scenario's first action is always `goto`. If you see `Navigation failed:` the app URL is wrong, blocked by auth, or down. Check `project.app_url` and try `curl -I <url>`.

### 5. Are screenshots being captured?

`ls uploads/test-screenshots/<case_id>/app_live/` — empty means Playwright crashed before any action ran, often a missing browser binary. Run `python -m playwright install chromium` and retry.

### 6. Is the live stream silent?

`_live_execution_events` is an in-process dict — if uvicorn restarted between "start execute" and "open SSE stream", events are lost. Reproduce by starting execution and the stream consumer together, or replay from the persisted `execution_log` after the run finishes.

---

## Reading the execution_log

Each scenario block looks like this:

```
SCENARIO 2/5: Submit with invalid email
  → goto "https://app.example.com"           [PASSED]
  → click "Yes, I have credentials"          [PASSED]
  → fill "First Name" = "John"               [PASSED]
  → fill "Email" = "notanemail"              [PASSED]
  → click "Submit"                           [PASSED]
  → assertVisible "Invalid email"            [FAILED] Not found
  Result: FAILED (6 steps, 1 errors)
```

`PASSED` on an action means the locator was found and the action dispatched. It does **not** mean the assertion is true unless the action itself is `assertVisible` / `assertAnyError`.

`Result: PASSED (N steps, 0 errors)` with a low N (e.g., 2 steps for a 12-step scenario) is the silent-skip failure — go back to step 1 of the ladder.

---

## When to invoke self-heal vs. fix manually

- **Selector drift** (field label changed in the app) → `/self-heal`. It re-crawls the DOM and rewrites Gherkin against real labels.
- **Wrong scenario coverage** (story changed, missing field) → regenerate Gherkin (`/generate-gherkin`), don't heal.
- **Parser bug** (new verb needed) → fix code via `add-test-action.md`; healing can't help.
- **Timing / flake** → file as flake via triage; the executor's built-in waits handle most timing.

Self-heal blanks `execution_result` and `execution_log` and sets `status = "ready"`, so always copy the failing log somewhere before invoking it.

---

## Triage hand-off

For a confirmed failure, `POST /api/triage/run/<run_id>` produces a structured root-cause hypothesis (category + confidence + suggested action). Use the category to decide:

| Triage category | Action |
|---|---|
| `selector_drift` | `/self-heal` |
| `timing` / `flake` | `/execute` again; if persistent, investigate |
| `assertion` / `app_bug` | File a defect; do **not** heal — healing would mask a real regression |
| `env` | Check `.env`, `DATABASE_URL`, Playwright install |
| `unknown` | Read the log manually; triage didn't get enough signal |

See `extend-triage.md` for changing categories or the action mapping.
