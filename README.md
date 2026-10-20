<div align="center">

# PR — AI Fitness Platform

### Your training history. Your next workout. Your AI coach.

**A full-stack, agentic fitness workspace that combines workout tracking, interactive strength analytics, personalized training programs, voice-assisted logging, and computer-vision form review.**

[Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Demo](#reproducible-demo-walkthrough) · [Limitations](#current-limitations-and-roadmap)

</div>

> **Hackathon prototype:** PR is a functional local-development application, not a clinically validated training system or a production-hosted service. The **Analytics**, **Planning**, and **Squat Form Review** workflows have been implemented. The **Accountability** and **Social** agents are proposed extensions and are **not** part of the current working prototype.

## Project overview

**Problem.** Workout data is often fragmented across spreadsheets, notes, fitness trackers, and videos. Logging sessions, understanding progressive trends, designing training programs, and getting usable technique feedback require separate workflows. Generic AI advice may also ignore the user's recorded performance.

**Solution.** PR brings these activities into a single workspace, with **Perry** as a shared, fitness-focused AI interface. Perry can retrieve authenticated workout metrics, answer questions, help generate plans from a verified exercise catalog, and explain observable patterns from locally processed squat videos. Users review and confirm changes before workout logs or AI-generated plans are saved.

**Target users.** Recreational lifters, strength-training beginners and intermediates, people following multiweek programs, and users who want understandable analytics and technique feedback.

**Why agentic AI?** PR does more than return generic text: Perry selects specialized retrieval tools based on user intent, incorporates account-specific training context, creates structured recommendations, and presents user-confirmed actions. The architecture uses a shared orchestrator with specialized analytics, planning, and computer-vision subsystems—not five independently autonomous agents.

## Features

| Area | Working prototype | Notes |
|---|---|---|
| Authentication | Clerk-based sign-in and user-scoped data access | Configure your own Clerk development instance |
| Fitness Portfolio | Robinhood-inspired exercise charts, volume and activity views | Data comes from logged workouts |
| Watchlists | Create/manage lists of favorite exercises; focus dashboard charts | Persisted per user |
| Weight units | Switch between kilograms (kg) and pounds (lb) | Display conversion; stored values are kept consistent |
| Workout logger | Search exercises, add/edit sets, weights and reps, finish workout | Completed workouts inform analytics |
| Exercise library | Free Exercise DB-backed search, filters, imagery and instructions | See third-party data attribution/licensing |
| Perry Chat | Fitness Q&A grounded in tools, conversation history | OpenRouter-powered; PostgreSQL-persisted chats |
| Hey Perry | Chrome-oriented voice input for fitness questions and confirmed set logging | Browser-dependent; no realtime barge-in |
| Training Studio | Plans on the left, Perry in the middle, saved routines on the right | Route: `/training-plans` |
| AI Training Planner | Generate a structured multiweek draft using history, goals and approved exercise IDs | Approval required before saving |
| Manual plans | Select exercises and individual sets/rep targets, save multiple plans | Repeated weekly structure in current AI generator |
| Workout templates | Create or AI-generate reusable routines; start from templates | Templates are not completed workouts |
| Preloaded workouts | Start a plan day or template with editable set rows and target-rep placeholders | Actual performance entered before finish |
| Squat Form Review | Upload video, browser-based pose estimation, rep counting, joint-angle graphs, keyframes and technique observations | Video is **not permanently uploaded or stored** |
| Perry Form Coaching | Explain structured squat observations and answer follow-ups | LLM receives measurements, **not original video** |

## Architecture

```mermaid
flowchart TD
    U[User] --> WEB[Next.js / React / TypeScript]
    WEB --> CLERK[Clerk authentication]
    WEB --> API[FastAPI authenticated endpoints]
    API --> DB[(PostgreSQL)]
    API --> PERRY[Perry orchestrator]
    PERRY --> TOOLS[Analytics and exercise-catalog tools]
    PERRY --> LLM[OpenRouter LLM]
    API --> PLAN[Planner generation and Pydantic validation]
    PLAN --> LLM
    PLAN --> CATALOG[Local exercise catalog JSON]
    WEB --> VISION[MediaPipe Pose Landmarker / TensorFlow Lite]
    VISION --> MEASURE[Browser movement analysis]
    MEASURE --> WEB
    WEB -->|Structured measurements and user question| API
    WEB -->|Only on user approval| API
```

### Specialized agentic capabilities

**Analytics Agent (implemented).** The shared Perry orchestrator selects read-only tools, including `get_recent_workouts`, `search_logged_exercises`, and `get_exercise_progress`, to retrieve training evidence associated with the authenticated user. The portfolio displays exercise history, personal records, frequency and estimated strength trends. Responses are grounded in returned metrics rather than generated numbers.

**Planning Agent (implemented).** A goal and constraints—training experience, available days, time, equipment and optional muscle focus—are combined with recent workouts and approved exercise-catalog candidates. OpenRouter generates a structured program; the Python backend checks exercise identifiers and prescriptions before returning a preview. A user explicitly approves a draft before saving it to PostgreSQL. Automated progression and plan adaptation based on completed sessions are **not yet implemented**.

**AI Form Review Agent (implemented for squat analysis).** MediaPipe estimates body landmarks from sampled video frames locally in the browser. TypeScript routines estimate joint angles, rep phases, timing and cross-rep variation, with quality checks and linked timestamps. Perry interprets a compact measurement summary to produce cautious coaching explanations. Single-camera 2D measurements are approximate, not definitive judgments about safety or technique.

**Accountability Agent (planned).** Would use plan schedules and completed sessions to propose reminders, adherence feedback, and rescheduling actions with user-controlled notifications and explicit approval.

**Social Agent (planned).** Would support opt-in PR Squads, challenges, invitations, and privacy-controlled performance sharing, based on verified workout logs.

### Human-in-the-loop boundaries

- Proposed training plans are previewed and approved before saving.
- Voice-interpreted sets require confirmation before being added to the logger.
- Starting a planned workout **prefills editable targets**, not completed performance.
- Form observations are informational coaching aids; the user chooses whether to act on them.
- Future adaptive edits, social sharing and reminder permissions would require explicit user control.

## Technology stack

| Layer | Technology | Use |
|---|---|---|
| Frontend | Next.js (App Router), React, TypeScript | Portfolio, Planner, workout logger, Form Review |
| UI | Tailwind CSS, shadcn/ui, Lucide | Components and responsive layouts |
| Charts | Recharts | Training visualizations and movement graphs |
| Backend | Python 3.12, FastAPI, Pydantic | Authenticated REST APIs and structured validation |
| Database | PostgreSQL, async SQLAlchemy, asyncpg | Workout logs, plans, templates and chats |
| Migrations | Alembic | Versioned database schema |
| Auth | Clerk | Identity and authenticated API calls |
| LLM | OpenRouter (configured Perry model; tested with `openai/gpt-4o-mini`) | Tool calling, workout generation, explanations |
| CV | `@mediapipe/tasks-vision`, MediaPipe Pose Landmarker / TensorFlow Lite | Browser-side landmark detection |
| Voice | Browser speech APIs / Chrome | Voice-based workout interactions |
| Local infrastructure | Docker Compose configuration (optional) | Database setup if provided by local Compose file |

## Repository layout

```text
PR---AI-Fitness-Platform/
├── apps/
│   ├── web/
│   │   ├── src/app/                 # Next.js routes and proxy API endpoints
│   │   ├── src/components/          # Portfolio, Perry, planner, voice, form review
│   │   ├── src/lib/                 # Shared client helpers and movement analysis
│   │   ├── public/                  # Public UI assets
│   │   ├── package.json
│   │   └── pnpm-lock.yaml
│   └── api/
│       ├── app/
│       │   ├── agents/perry/        # Perry orchestrator
│       │   ├── api/v1/             # FastAPI endpoints
│       │   ├── models/             # SQLAlchemy models
│       │   ├── schemas/            # Validation models
│       │   └── services/           # Analytics, history, planner
│       ├── data/exercises.json     # Exercise catalog
│       ├── alembic/                # IMPORTANT: commit migrations
│       └── alembic.ini
|       └── requirements.txt 
├── infrastructure/
│   └── docker-compose.yml          # Optional local services; inspect before use
├── .gitignore
└── README.md
```

> Paths above reflect the project structure used during development. The initial public repository may be empty until the local code is pushed; check the committed tree for any changes.

## Getting started

### Prerequisites

- **macOS, Linux or Windows/WSL** with a modern browser; **Chrome** is recommended for voice features.
- **Node.js** supported by the committed Next.js version, and **pnpm** (use the package manager/version specified by the project's lockfile and `package.json` when available).
- **Python 3.12** and `pip`.
- **PostgreSQL** accessible locally (the development environment used port **5433**, not necessarily the default 5432).
- A **Clerk** application (development instance) and an **OpenRouter** API key for AI features.
- Internet access on first Form Review use to download MediaPipe runtime/model assets.

### 1. Clone

```bash
git clone https://github.com/Nirmitraj/PR---AI-Fitness-Platform.git
cd PR---AI-Fitness-Platform
```

### 2. Configure PostgreSQL

Create a database (example name `pr_fitness`) and a dedicated login with permissions to create tables. You may use an existing local PostgreSQL installation or inspect `infrastructure/docker-compose.yml` and start it with Docker Compose if it defines the desired database service:

```bash
# Optional — only if the checked-in Compose file defines your database:
docker compose -f infrastructure/docker-compose.yml up -d
```

**Never commit database credentials.** Use your own username, password, database name and actual port. For example, a backend SQLAlchemy URL using asyncpg has the form:

```text
postgresql+asyncpg://YOUR_DB_USER:YOUR_DB_PASSWORD@127.0.0.1:5433/pr_fitness
```

The example `5433` reflects the development setup; use `5432` if that is the port your PostgreSQL service exposes. Verify the Compose file's environment variables/ports rather than assuming them.

### 3. Backend setup

```bash
cd apps/api
python3.12 -m venv venv
source venv/bin/activate             # Windows PowerShell: .\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

<CodeBlock language="markdown" editable>
**Install Backend Dependencies**

PR uses Python 3.12 and FastAPI. All required Python packages and their pinned versions are listed in `apps/api/requirements.txt`.

From the project root:

```bash
cd apps/api

# Create a virtual environment
python3.12 -m venv venv

# Activate it (macOS/Linux)
source venv/bin/activate

# Upgrade pip
python -m pip install --upgrade pip

# Install all backend dependencies
python -m pip install -r requirements.txt
```


Create `apps/api/.env` with values from your own services (example variable names used by the PR backend/agent):

```dotenv
DATABASE_URL=postgresql+asyncpg://YOUR_DB_USER:YOUR_DB_PASSWORD@127.0.0.1:5433/pr_fitness
OPENROUTER_API_KEY=YOUR_OPENROUTER_API_KEY
PERRY_INTELLIGENCE_MODEL=openai/gpt-4o-mini
PERRY_PLANNER_MODEL=openai/gpt-4o-mini
```

**Clerk backend configuration:** Review `apps/api/app/core/config.py`, `auth.py` and `current_user.py` for the exact Clerk verification settings required by the committed revision, and provide them via environment variables. The backend must be able to verify Clerk tokens; a frontend publishable key alone is insufficient. Check the actual config code before adopting environment-variable names from other Clerk projects.

Run database migrations (these migration files must be committed):

```bash
alembic upgrade head
```

Start FastAPI:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API reference: `http://127.0.0.1:8000/docs`.

### 4. Frontend setup

Open a **second terminal** from the repository root:

```bash
cd apps/web
pnpm install --frozen-lockfile
```

Create `apps/web/.env.local` using your own Clerk instance and application backend URL. The following is an **example**, not a verified exhaustive list of this project's required variable names:

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=YOUR_CLERK_PUBLISHABLE_KEY
CLERK_SECRET_KEY=YOUR_CLERK_SECRET_KEY
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

The precise API-base and auth variable names used by the frontend can be checked in the `src/app/api/` proxy route files and any configuration helpers. Use those definitions if they differ from this example. Do not copy `.env` files into Git.

Run checks, then start Next.js:

```bash
pnpm exec tsc --noEmit
pnpm lint
pnpm dev
```

Open **http://localhost:3000** and sign in using the configured Clerk development instance.

### 5. MediaPipe / Form Review assets

The frontend uses `@mediapipe/tasks-vision`. `pnpm install` installs the dependency declared in `apps/web/package.json`; **do not separately install an arbitrary package version**. The browser downloads the model/runtime URLs referenced by `FormReview.tsx` on first use. A missing or blocked model URL can prevent video analysis. Chrome is recommended for initial reproduction.

The application currently analyzes **squat videos**. Upload a short side-view clip with the whole body visible; Form Review will sample frames, estimate landmarks, calculate angles and display rep-specific observations. The **video is not saved permanently**.

## Reproducible demo walkthrough

A reproducible demo needs **both servers running, a configured database, and signed-in account**. Build up sample workout history first; empty accounts naturally have limited analytics and personalization.

| Step | User action | Expected result |
|---|---|---|
| 1 — Record workout | Go to `/workouts/new`, add an exercise, enter actual sets/weights/reps and finish | Workout is saved and appears in history |
| 2 — Check portfolio | Open `/portfolio`, select the logged exercise | Graphs and metrics reflect the recorded session |
| 3 — Watchlist | Create/select an exercise watchlist | Quick exercise focus in Portfolio |
| 4 — Unit preference | Switch kg ↔ lb | Displayed weights change units without double-converting stored data |
| 5 — Perry analytics | Ask “What is my highest logged deadlift?” (after recording deadlifts) | Perry retrieves real user-scoped exercise records and explains them |
| 6 — Planning | Open `/training-plans`, ask Perry to create a four-week strength plan, enter constraints | Validated multiweek draft with real catalog exercises |
| 7 — Review & save | Inspect the preview, click Approve & Save | Plan persists in left sidebar after refresh |
| 8 — Start plan day | Click Start on a plan session | Exercises and set rows preload with target-rep placeholders; log actual reps/weights |
| 9 — Saved workout | Create a workout template on the right and start it | Template preloads without counting as completed performance |
| 10 — Form review | Open `/form-review`, upload a squat video and Analyze | Skeleton, detected reps, joint-angle graphs, clickable keyframes and technique observations |
| 11 — Perry form coach | Click Get Perry's Review and ask about a rep | Answer uses the calculated observation summary; chat saved in history |
| 12 — Voice (Chrome) | Use Hey Perry in workout logger; dictate a set and confirm | Set is added to editable workout state after confirmation |

### Representative evaluation results

During local development, the planning API returned **HTTP 200** for a **four-week, three-days-per-week plan**, yielding **12 scheduled sessions** and reporting **10 recent workouts** plus **72 catalog candidates** as generation context. A squat-video test correctly detected **two repetitions** with estimated bottom-position knee angles near **40°** and **39°**, and charts/keyframes were displayed. These are **development observations**, not benchmark accuracy results; users should validate with their own account and video.

Previously encountered issues included model-generated invalid catalog identifiers (addressed with constrained references and validation), MediaPipe's informational CPU delegate message appearing as a Next.js error overlay (handled separately from inference), and workout preload routing bugs (subsequently tested in the local development workflow). Browser and device behavior can still vary.

## API and data ownership

The application uses authenticated API routes to manage workouts, plans, templates, watchlists and Perry conversations. Relevant backend route modules include:

```text
apps/api/app/api/v1/workouts.py
apps/api/app/api/v1/workout_templates.py
apps/api/app/api/v1/training_plans.py
apps/api/app/api/v1/perry.py
apps/api/app/api/v1/exercises.py
```

Use `http://127.0.0.1:8000/docs` for the **actual route contracts** in the checked-out version. Planner and workout writes are validated server-side and scoped to the signed-in user. A saved workout *template* is separate from a completed workout *log*. For the prototype, starting a planned workout does not guarantee automatic plan-completion tracking.

## Privacy, security and responsible use

- **Never commit** `.env`, `.env.local`, keys, credentials or database dumps. Use `.env.example` templates with placeholders only.
- Workout history and chat data are user-associated in PostgreSQL; production deployment needs thorough authorization tests, secure transport, rate limiting, backups and retention policies.
- **Original Form Review videos are processed locally in the browser** and are not permanently uploaded by the current implementation. **Structured measurement summaries and coaching questions can be sent to OpenRouter and persisted in Perry chat history.** Consult the provider's data-handling terms for deployment.
- Computer-vision measurements from one camera are approximate. PR does not diagnose injuries or certify safe technique. Stop and seek qualified guidance for pain or injury concerns.
- Exercise information and media sourced from third parties remain subject to their licenses and attribution requirements. Confirm redistribution rights for `apps/api/data/exercises.json` and associated assets before public release.

## Current limitations and roadmap

| Feature | Status |
|---|---|
| Analytics, watchlists, kg/lb, workout logs | Working prototype |
| Perry fitness Q&A, tool calling, persistent chat | Working prototype |
| Voice set logging | Chrome-first; turn-based, not native realtime barge-in |
| Planner and saved workout templates | Working prototype; plan revisions and auto progression not implemented |
| Squat Form Review and Perry interpretation | Working prototype; camera-dependent, unvalidated biomechanics |
| Persistent form-review video storage/history | Not implemented |
| Deadlift and bench-press pose-specific analysis | Planned |
| Autonomous Accountability Agent | Planned |
| PR Squads and Social Agent | Planned |

**Planned work:** workout-to-plan completion association; set-level target loads and progressive-overload proposals; approval-based adaptive planning; secure opt-in form-review storage and comparisons; validated support for additional lifts; and opt-in social/accountability features.

## Troubleshooting

**Frontend works but API features fail:** Confirm FastAPI is running on port 8000, the frontend proxy points to it, and both Clerk configurations belong to the intended environment.

**Database connection/migration errors:** Verify PostgreSQL is running, the port/user/database are correct, and run `alembic current` / `alembic heads` before `alembic upgrade head`. Keep migration revisions in Git.

**Perry fails to respond:** Confirm the FastAPI environment has a valid `OPENROUTER_API_KEY`, and the configured model is supported by your OpenRouter account. Check backend logs without exposing keys.

**Form Review fails to initialize:** Check network access to the referenced MediaPipe WASM/model assets and use Chrome. The message `INFO: Created TensorFlow Lite XNNPACK delegate for CPU` alone is normally informational.

**Voice logging unavailable:** Check Chrome microphone permissions and browser speech API support. Safari and other browsers may behave differently.

**`pnpm install` fails:** Use the lockfile and package manager compatible with the committed project. Don't bypass supply-chain policy failures without understanding them.

## Development and contribution notes

- Commit Python source, Next.js source, **Alembic revisions**, the exercise catalog (only if redistribution is permitted), configuration templates, and lockfiles.
- Ignore `venv/`, `.venv/`, `node_modules/`, `.next/`, caches, compiled artifacts and all secrets.
- Record major changes in version control; run `pnpm exec tsc --noEmit` and `pnpm lint` before pushing frontend changes.
- When contributing new agent actions, keep database mutation behind authenticated APIs, validate generated IDs/schema, and require user confirmation before consequential writes.

## Repository

**GitHub:** https://github.com/Nirmitraj/PR---AI-Fitness-Platform

**Hackathon theme:** Agentic AI

**Project:** PR — AI Fitness Platform

---

<div align="center">

**PR — Make every rep count.**

</div>
