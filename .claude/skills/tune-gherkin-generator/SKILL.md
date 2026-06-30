---
name: tune-gherkin-generator
description: Safely edit the GPT prompt in generate_gherkin() / self_heal() — covers the parser contract, coverage rules, DOM-crawl block, and what NOT to change without regression testing.
---

# tune-gherkin-generator

Safely modify the GPT prompt that produces Gherkin scenarios from a JIRA story, without breaking the downstream parser/executor.

## When to use

- The generator produces scenarios that don't compile to actions (steps get skipped at runtime).
- A new form type / page pattern needs different coverage (e.g., multi-step wizards, file uploads, search-and-select).
- The story description format changed (e.g., new BRD section) and the prompt should reference it.

The prompt lives in `generate_gherkin()` in `server_py/routes/test_execution.py` (around line 364). A second, similar prompt lives in `self_heal()` (around line 2026) — most edits need to apply to **both**.

---

## The two contracts the prompt must satisfy

1. **Parser contract.** Every step the LLM emits must match a regex in `_parse_gherkin_to_actions`. See `gherkin-authoring.md` for the supported phrasings. If you let the LLM invent new phrasings, the parser silently drops them and the test "passes" with zero actions.
2. **Coverage contract.** The UI shows scenario count and result counts; the regression suite copies scenarios verbatim. Stay in the **4–6 scenarios per story** range — fewer makes the dashboard look sparse, more burns runtime.

---

## What to keep when editing the prompt

These elements load-bear something downstream. Touch them only if you understand the consequence:

| Section | Why it's there |
|---|---|
| `Return ONLY the Gherkin feature file content. No explanations, no markdown fences.` | Strips fences but a trailing prose paragraph will end up in `gherkin_script` and parse to garbage. |
| `Tags: @{priority} @{jira_key} @automated` | The TriageCard / regression filters key off these tags. |
| `Background:` containing `navigate to "<url>"` | Without this every scenario starts on `about:blank`. |
| The DOM-fields block (`{dom_fields}`) | The crawler injects real field labels here. Removing it makes the LLM invent labels that don't exist in the live page → selector_drift failures. |
| `Use DOM field labels when available, otherwise use field names from the story context.` | This sentence is what makes the LLM prefer real labels over plausible-sounding ones. |
| Test data defaults (`John`, `Doe`, `john.doe@example.com`, `+1234567890`, `Hilton Worldwide`) | The regression diff is easier to read when fixtures are stable. |

---

## Safe edits

These are low-risk:

- **Adding a new scenario type.** Add a numbered bullet under "WHAT TO GENERATE". Keep the total at 4–6.
- **Mentioning a new Gherkin verb.** Add a one-line example under "Rules", using the exact phrasing the parser expects.
- **Sharpening hints for a page pattern.** Add a paragraph like "If the form has a stepper, generate one scenario per step; the final scenario asserts the success page."
- **Changing test-data values.** Update both the prompt and `gherkin-authoring.md` so humans and the LLM stay in sync.

---

## Risky edits (require regression testing)

- Removing `response_format` / changing model. Currently the call uses `gpt-4o` with **no** `response_format` (free-form text) — Gherkin is plain text, not JSON. Don't add `response_format={"type": "json_object"}` here; that's only for `services/failure_triage.py`.
- Lowering temperature below the current implicit default — too deterministic and you lose coverage variety on the "different valid data" scenario.
- Removing the "1 action per step line" instruction — the parser only matches the first verb on a line.

---

## Editing the self-healing prompt in lock-step

`self_heal()` in the same file has an analogous prompt block titled `## IMPORTANT CONTEXT`. It explicitly lists the supported step patterns:

```
- Fill fields: `I type "value" into the "Field Name" field` ...
- Click buttons: `I click the "Button Text" button`
- Select radio: `I select the radio option "Option text"`
- ...
```

When you change the supported phrasings (via `add-test-action.md`), update this list too. Otherwise the healer "fixes" working steps into broken ones.

---

## Verification loop

1. Pick a representative `TestCase` in the dev DB (any sprint story).
2. `POST /api/test-execution/<case_id>/generate-gherkin` and read the returned `gherkin_script`.
3. Run the parser sanity check from `gherkin-authoring.md`:
   ```python
   for s in _split_gherkin_scenarios(gherkin):
       print(len(_parse_gherkin_to_actions(s)), "actions")
   ```
   Every scenario should produce roughly `(form_fields + 2)` actions for a happy path and `1–3` for validation scenarios. A scenario showing `0–1` actions is broken.
4. Approve and execute against a known-good app URL; the execution_log should not contain `Unknown action` or `Not found`.

---

## Where edits should NOT go

- **Do not** put parser-specific phrasing in `services/regression_service.py`. Regression copies scenarios from approved cases verbatim — it doesn't regenerate Gherkin.
- **Do not** edit `_parse_gherkin_to_actions` to accept whatever the LLM produces. The parser is the contract; the prompt obeys it, not the other way around.
- **Do not** put DOM crawl logic in the prompt. `_crawl_dom_fields()` runs first and injects results — keep that separation.
