# Labeler

A small data labeling tool for NLP datasets. The backend uses FastAPI and SQLite, and the frontend uses Next.js. The
interface is Persian and right-to-left, and the labeling screen works on a phone.

## Features

- Persian and English interface, with a switch in the header and the browser language as the default.
- An admin account, and annotator accounts created by the admin.
- Create a project, upload a raw dataset (JSONL, JSON or CSV) and define the labels.
- Versioned labeling guideline: every save creates a new version.
- Add and remove project members.
- Create an overlapping or single-annotator phase with any percentage.
- Shuffle and balance items across annotators, with a blind mode that hides the source.
- Cohen's kappa for two annotators and Fleiss' kappa for more.
- Next-phase advice from the kappa threshold and the guideline version.
- Dashboard with progress, labeled and remaining counts.
- Export to JSONL or CSV, with dedupe, disagreement removal and class balancing.

## Requirements

- Python 3.10 or newer, with the packages in `backend/requirements.txt`
- Node.js 20 or newer

## Run

Once, install the Python packages and the frontend packages:

```bash
pip install -r backend/requirements.txt
cd frontend && npm install && cd ..
```

Then start both services with one command:

```bash
npm run dev
```

It starts the API on `http://127.0.0.1:8010` and the app on `http://127.0.0.1:3000`, and prefixes each log line with
`api` or `web`. Press Ctrl+C to stop both. `API_PORT`, `API_HOST` and `WEB_PORT` change the addresses. The backend is
not reloaded on a file change; restart the command after you edit Python code.

To start the services by hand, in two terminals:

```bash
# 1) backend
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8010

# 2) frontend
cd frontend
npm run dev -- --port 3000
```

App URL: `http://127.0.0.1:3000`

The first run creates the admin account:

| Environment variable      | Default |
|---------------------------|---------|
| `LABELER_ADMIN`           | `admin` |
| `LABELER_ADMIN_PASSWORD`  | `admin` |

Change the password with the environment variable before real use. If you move the backend, set `NEXT_PUBLIC_API_URL`
in the frontend.

The interface language comes from the browser on the first visit and is stored in the browser after that. The
`EN` / `فا` button in the header changes it, and the API messages follow the same language through the
`Accept-Language` header.

## Tests

```bash
npm test            # backend and frontend
npm run test:api    # backend only
npm run test:web    # frontend only
```

Install the test tools once with `pip install -r backend/requirements-dev.txt` and `npm install` inside `frontend/`.
`docs/testing.md` lists what each suite covers and the rules for a change.

## Database

SQLite is created next to the backend: `backend/labeler.db`. For a fresh start, stop the service and delete that file.

## Layout

```
labeler/
  backend/
    app/
      main.py          FastAPI entry point
      db.py            SQLite engine and the admin seed
      models.py        tables
      security.py      passwords and sessions
      kappa.py         kappa and next-phase advice
      stats.py         shared statistics
      routers/         API routes
    requirements.txt
  frontend/
    src/app/           pages
    src/components/    UI parts
    src/lib/           API client and data types
```

## Typical flow

1. The admin signs in.
2. The admin creates an account for each annotator on the "Annotators" page.
3. On the new project form, the admin enters the name, the labels, the guideline and the dataset file.
4. On the members tab, the admin adds annotators to the project.
5. On the phases tab, the admin creates a 10 percent overlapping phase with two annotators.
6. When the phase is complete, the admin closes it and the tool computes kappa.
7. If kappa is above the threshold, the tool suggests a single-annotator phase. Otherwise the admin updates the
   guideline and runs another overlapping phase.
8. At the end, the admin downloads the final file from the export tab.
