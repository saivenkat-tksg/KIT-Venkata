---
name: self-heal-and-triage
description: Extend or tune KIT's AI failure-triage classifier (categories, actions, JSON schema) and the Gherkin self-healing prompt + governance rules.
---

# self-heal-and-triage

Extend or tune KIT's two AI-driven failure flows: **failure triage** (classify why a run failed) and **self-healing** (rewrite the Gherkin so the next run succeeds).

## When to use

- Adding a new failure category (e.g., `auth_expired`, `csp_block`).
- Changing how a triage category maps to a suggested action.
- Adjusting the self-healing prompt so it handles a new page pattern (modals, OTP, captchas).
- Adding a governance rule for which proposals can auto-approve.

## What the two flows do, and what they don't

| Flow | Lives in | Trigger | Output |
|---|---|---|---|
| Triage | `server_py/services/failure_triage.py` | `POST /api/triage/run/<run_id>` | `TestRunTriage` row with `category`, `confidence`, `hypothesis`, `evidence[]`, `suggested_action` |
| Self-heal | `self_heal()` in `server_py/routes/test_execution.py` | `POST /api/test-execution/<case_id>/self-heal` | Rewrites `case.gherkin_script` + `case.playwright_code`; preserves prior in `self_healing_log` |
| Governance | `server_py/services/healing_governance.py` | Called from `routes/healing.py` when creating proposals | Decides if a `HealingProposal` is auto-approved or needs review |

Triage **classifies**, healing **acts**. The flows are independent — you can run either without the other — but the natural pipeline is `failed run → triage → if selector_drift then self-heal`.

---

## Adding a new triage category

The contract lives in `failure_triage.py`:

```python
VALID_CATEGORIES = {
    "selector_drift", "timing", "assertion", "network",
    "app_bug", "env", "flake", "unknown",
}
VALID_ACTIONS = {"self_heal", "retry", "file_bug", "update_test", "investigate"}
```

To add `auth_expired`:

1. Add `"auth_expired"` to `VALID_CATEGORIES`.
2. Edit the `SYSTEM_PROMPT` constant — both the "Allowed categories" list **and** the JSON output schema example. The LLM only emits categories it sees in the prompt; the set is for post-validation.
3. Decide which existing `suggested_action` it maps to. `auth_expired` probably wants `investigate` (a human needs to refresh creds) — there's no `refresh_auth` action and inventing one means wiring a new healing path.
4. If the new category needs a new action, add it to `VALID_ACTIONS`, the prompt, and the consumer in `client/src/components/triage-card.tsx` (action buttons are rendered from this set).
5. Update the action-mapping table in `debug-test-execution.md`.

The triage call uses `response_format={"type": "json_object"}` — keep the JSON schema in the prompt aligned with what `_parse_triage_response()` expects, or parsing will fail and the run will be marked unknown.

---

## Tuning self-healing

`self_heal()` does three things in order:

1. Crawls the live page (`_crawl_page_sync(app_url)`) and injects the real DOM into the prompt.
2. Asks `gpt-4o` to rewrite the failed Gherkin against that DOM, given the execution log.
3. Regenerates `playwright_code` from the healed Gherkin via `_generate_playwright_code` and clears `execution_result` / `execution_log`.

The two prompt edits to know about:

- **The pattern list** (`The execution engine parses Gherkin steps using these patterns: ...`). This MUST mirror what `_parse_gherkin_to_actions` accepts. When `add-test-action.md` adds a verb, add it here too — otherwise the healer rewrites working steps into broken ones.
- **The "Common fixes" bullets**. Each bullet teaches the LLM how to recover from a class of failure. Add a bullet when you find a recurring failure mode the healer doesn't get right (e.g., "If the log shows `assertVisible` failed on the success page, the form may have a confirmation modal — add an `I click "OK"` step before the assertion.").

Things the healer is **not** allowed to do:

- Change the `Feature:` name, tags, or `Background:` (UI/regression depends on stable identity).
- Invent fields that weren't in the DOM crawl (causes the next run to fail differently).
- Wrap output in markdown fences. The post-processor strips one fence, but extra prose ends up in `gherkin_script` and corrupts the parser.

If you add a healer-specific output expectation, also enforce it after the LLM call (`if "Feature:" not in healed_gherkin: rollback`).

---

## Healing governance

`services/healing_governance.py` decides whether a `HealingProposal` (a queued, reviewable healing suggestion) is `auto_approved` or `needs_review`. Typical rule shapes:

- Confidence threshold: `auto_approve if triage.confidence >= 80 and category == "selector_drift"`.
- Diff size: reject auto-approval if the healed Gherkin changes more than N steps from the original.
- Scope: only auto-approve in non-regression suites (regression failures are higher-signal and want human eyes).

When changing rules, also update the seed in `routes/healing.py::seed_demo` so demo data still produces a mix of approved/rejected/pending proposals.

---

## Verification

After any edit:

1. **Triage prompt change:** craft a synthetic failed run with a log that *should* match the new category, hit `/api/triage/run/<run_id>`, confirm `category` matches and `confidence >= 60`.
2. **Self-heal prompt change:** take a known `selector_drift` case (label changed in the app), confirm the healed Gherkin uses the real label from the live DOM and the next `/execute` passes.
3. **Governance change:** create proposals at both ends of the confidence range; confirm one auto-approves and one queues for review.
4. **Schema change:** run the parser on the healed output:
   ```python
   from server_py.routes.test_execution import _parse_gherkin_to_actions
   assert len(_parse_gherkin_to_actions(healed_gherkin)) >= len(_parse_gherkin_to_actions(case.gherkin_script))
   ```
   A heal that drops actions usually means the LLM lost the plot — investigate before shipping.

---

## Cost / latency notes

- Triage: short prompt, structured JSON output → cheap. Safe to call on every failure.
- Self-heal: includes a full DOM crawl + screenshot (vision input) → expensive (~5–10s, multi-cent). Don't auto-trigger it from the UI on every failure — gate it behind the triage `selected_action == "self_heal"`.
- Both use `gpt-4o`. Don't downgrade to `gpt-4o-mini` for self-heal — the vision-grounding quality drop is visible.
