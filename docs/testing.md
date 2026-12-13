# Testing

The tests cover the behavior a change must not break. Read this file before you change the backend or the shared
frontend logic, and run the suite before you commit.

## Run

```bash
npm test            # both suites
npm run test:api    # backend only
npm run test:web    # frontend only
```

Install the tools once:

```bash
pip install -r backend/requirements-dev.txt
cd frontend && npm install
```

## Backend — pytest

`backend/tests/` holds the suite. `conftest.py` points `LABELER_DB` at a temporary file and drops all tables before
each test, so the tests never touch `backend/labeler.db`.

| File | Covers |
|:-----|:-------|
| `test_kappa.py` | Cohen and Fleiss kappa, raw agreement, the kappa wording, next-phase advice |
| `test_auth.py` | Login, session, logout, message language from `Accept-Language` |
| `test_projects.py` | Project creation rules, dataset import and dedupe, guideline versions, members, permissions |
| `test_workflow.py` | Phase creation, the annotator queue, undo, phase closing, export preview and CSV |

Each test calls the API through `TestClient(app)`; nothing talks to the network or to a real database file.

## Frontend — vitest

`frontend/src/**/*.test.ts` holds the suite. It runs in the Node environment, so it covers pure logic only.

| File | Covers |
|:-----|:-------|
| `messages.test.ts` | Both dictionaries have the same keys, no empty entry, placeholder filling |
| `format.test.ts` | Numbers, percent and date output per language, kappa colors |
| `locale.test.ts` | Locale detection: stored choice, browser language, fallback |

## Rules for a change

1. Add or update a test when you change a function with a rule in it: a kappa formula, a permission check, an import
   filter, a message, a formatter.
2. Keep the test name as the statement of what must hold. The body only asserts it.
3. Do not weaken an assertion to make a failure pass. Fix the code or report the defect.
4. Test through the public entry point: an HTTP route, a formatter, a dictionary. Do not test private helpers.
5. Use the same language as the code around you: English in tests, regardless of the interface language.

## Not covered

- No browser or end-to-end tests. The pages, the keyboard shortcuts and the language switch are checked by hand.
- No tests for the React components or the hooks.
- The German-style lint findings in the frontend (`react-hooks/set-state-in-effect`) are known and open.
