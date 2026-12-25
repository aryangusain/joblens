# JobLens

[![CI](https://github.com/aryangusain/joblens/actions/workflows/ci.yml/badge.svg)](https://github.com/aryangusain/joblens/actions/workflows/ci.yml)

JobLens is a full-stack job application tracker. It follows each application from wishlist to offer, emails you when it's time to follow up, and uses AI to compare a job description with your resume.

**Live app: [joblens.aryanx.dev](https://joblens.aryanx.dev)** (sign in with any Google account)

![The applications list, with search, a status filter and a coloured status for each application](docs/screenshots/applications.jpg)

## Features

- **Status pipeline:** move each application through Wishlist, Applied, OA, Interview, Offer and Rejected, with a dated history of every change.
- **Search and filters:** search by company or role and filter by status. Filters live in the URL, so a view can be bookmarked.
- **Follow-up reminders:** pick a date and time, and a background worker sends the email.
- **AI job analysis:** a match score, matching and missing skills, and suggestions.
- **Google sign-in:** no password to remember, and every account has a real email address.
- **Secure sessions:** short-lived access tokens, with refresh tokens that work only once.

| Status history and reminders | AI job analysis |
| --- | --- |
| ![Status history above a form for adding reminders](docs/screenshots/reminders.jpg) | ![An analysis with a match score, skills and suggestions](docs/screenshots/analysis.jpg) |

## Architecture

```mermaid
flowchart TB
  browser["Browser<br/>React + TanStack Query"]
  google["Google<br/>sign-in"]
  api["API<br/>Node.js + Express"]
  postgres[("PostgreSQL<br/>all app data")]
  redis[("Redis<br/>queues, rate limits")]
  worker["Worker<br/>Node.js + BullMQ"]
  gemini["Gemini API"]
  resend["Resend API"]
  inbox["User's inbox"]

  browser -->|"REST /api/v1<br/>JWT + refresh cookie"| api
  browser -->|"user picks<br/>an account"| google
  api -->|"swaps login code<br/>for the user's identity"| google
  api -->|"reads and writes"| postgres
  api -->|"counts requests,<br/>queues analysis jobs"| redis
  worker <-->|"loads data,<br/>saves results"| postgres
  redis <-->|"runs jobs, queues<br/>due reminders"| worker
  worker -->|"analyses job<br/>description"| gemini
  worker -->|"sends reminder"| resend
  resend -->|"email"| inbox
```

The API and the worker are separate processes that share one codebase. LLM calls and emails run in the worker, so a slow one never holds up a request, and the worker can restart without taking the API down. PostgreSQL is the source of truth. Redis holds only job queues and rate-limit counters. Google is involved only when someone signs in; after that, the API checks its own tokens.

Inside the API, a request goes route → controller → service. Controllers handle HTTP, and services hold the business logic and are the only layer that touches the database.

### What happens when you sign in

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant G as Google
  participant P as PostgreSQL

  B->>A: GET /auth/google
  A-->>B: Redirect to Google, and set a cookie with state and PKCE verifier
  B->>G: Choose an account
  G-->>B: Redirect to the API with a code and state
  B->>A: GET /auth/google/callback
  A->>A: Compare state with the cookie
  alt State doesn't match, or the user cancelled
    A-->>B: Redirect to /login with an error
  else State matches
    A->>G: Exchange code and PKCE verifier
    G-->>A: ID token
    A->>A: Verify the token and that the email is verified
    A->>P: Find or create the user by Google ID
    A->>P: Save a hash of the refresh token
    A-->>B: Redirect to the app, and set the refresh cookie
    B->>A: POST /auth/refresh
    A->>P: Replace the refresh token
    A-->>B: Access token and a new refresh cookie
  end
```

The last step also runs on every page load, which is how a session survives a reload: the access token is kept only in memory and lasts 15 minutes.

### What happens when you run an analysis

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant P as PostgreSQL
  participant Q as Redis queue
  participant W as Worker
  participant G as Gemini

  B->>A: POST /applications/:id/analysis
  A->>P: Has this input been analysed before?
  alt Yes, use the saved result
    A-->>B: 200 with the result
  else No
    A->>P: Save analysis as PENDING
    A->>Q: Add job (ID only)
    A-->>B: 202 Accepted
    par In the background
      Q->>W: Deliver job
      W->>P: Load job description and resume
      W->>G: Ask for structured JSON
      G-->>W: Answer
      W->>W: Validate with Zod
      W->>P: Save as COMPLETED or FAILED
    and Every 2 s while PENDING
      B->>A: GET /applications/:id/analysis
      A->>P: Read the analysis
      A-->>B: Status, and the result when ready
    end
  end
```

Reminders work in a similar way. Every minute the worker looks for reminders that are due and queues one email job for each, so one failed email doesn't affect the others.

## Tech stack

| Area | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, TanStack Query, React Router, React Hook Form, Tailwind CSS, shadcn/ui |
| API | Node.js, Express, TypeScript, Zod, Google OAuth, Pino |
| Data | PostgreSQL, Prisma, Redis |
| Background jobs | BullMQ, Resend (email), Gemini (AI) |
| Testing and CI | Jest, Supertest, Vitest, Testing Library, GitHub Actions |
| Hosting | Docker, Railway |

## Design decisions

- **Slow work goes through a queue.** The API saves the request, queues a job and answers `202`. Jobs are tried up to three times with increasing delays, and carry only IDs, so the worker always reads current data.
- **Google proves who the user is; the app runs its own sessions.** Sign-in uses the authorization code flow on the server, with `state` to stop forged logins and PKCE to protect the code. The API then issues its own tokens, and none of them ever appear in a URL. Users are matched by Google's permanent account ID, because an email address can change.
- **Refresh tokens rotate, and reuse is treated as theft.** Each token works once and is stored only as a hash. Using an old one revokes that login on the server. The frontend therefore allows only one refresh at a time, even across browser tabs.
- **Reminders use a scan every minute, not delayed jobs.** PostgreSQL stays the single record of what is due, so deleting a reminder needs no change in Redis, and losing Redis loses no reminders. The cost is that an email can be about a minute late. Jobs can run more than once, so each send first checks whether the reminder is done, and passes Resend an idempotency key.
- **LLM output is untrusted.** It's checked against a Zod schema and asked for once more if it doesn't fit; after that the analysis is marked as failed. Repeated inputs reuse the saved result, and each user can run 10 new analyses in 24 hours.
- **The list uses cursor pagination, not offsets.** Adding or deleting an application while you scroll doesn't repeat or skip rows, and later pages are as fast as the first.
- **Another user's data returns `404`, not `403`.** A `403` would confirm that the record exists.

## Run it locally

You need [Node.js](https://nodejs.org) 24 or newer and [Docker](https://www.docker.com).

**1. Get the code and start PostgreSQL and Redis**

```bash
git clone https://github.com/aryangusain/joblens.git
cd joblens
docker compose up -d
```

**2. Set up the API**

```bash
cd api
npm ci
cp .env.example .env
```

Fill in the five empty values in `api/.env`:

| Variable | Where to get it |
| --- | --- |
| `JWT_SECRET` | Run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | [Google Cloud Console](https://console.cloud.google.com/auth/clients), as described below |
| `RESEND_API_KEY` | [resend.com](https://resend.com) (free tier) |
| `GEMINI_API_KEY` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (free tier) |

For Google sign-in, create a project and set up its consent screen with the audience "External", adding your own Google account as a test user. Then create a client of type "Web application" with this authorized redirect URI:

```
http://localhost:5173/api/v1/auth/google/callback
```

The API won't start if any value is empty. To look around without reminder emails or AI analysis, put any text in the last two. With the default sender, Resend only delivers to the email address of your own Resend account.

Then create the database tables:

```bash
npx prisma migrate deploy
```

**3. Start the app**

Run each of these in its own terminal, from the `joblens` folder:

```bash
cd api && npm run dev          # API on http://localhost:3000
```

```bash
cd api && npm run worker:dev   # sends reminders and runs analyses
```

```bash
cd web && npm ci && npm run dev   # frontend on http://localhost:5173
```

Open <http://localhost:5173> and continue with Google. If you see "Couldn't restore your session", the API isn't running.

## Tests

```bash
cd api && npm test   # needs PostgreSQL and Redis running
cd web && npm test
```

The API tests run against real PostgreSQL and Redis, in a separate test database, with Google, email and the LLM mocked. They cover each endpoint's normal use, invalid input, missing login and access to another user's data. CI runs the type-check, linter and tests for both apps on every pull request, and checks that the production image builds.

## Deployment

The app runs on [Railway](https://railway.com) as four services: the API, the worker, PostgreSQL and Redis. Only the API is public.

- **One Docker image runs both the API and the worker.** The start command picks which: `node dist/server.js` (the default) or `node dist/worker.js`.
- **Express also serves the built frontend in production.** The app and the API share one address, which the `SameSite=Strict` refresh cookie relies on. The cost is having no CDN.
- **Migrations run before each release.** The API's pre-deploy command is `npx prisma migrate deploy`. If it fails, the old version keeps running.

To build the image yourself:

```bash
docker build -t joblens .
```

It needs the same variables as `api/.env.example`, with these differences in production:

| Variable | Value |
| --- | --- |
| `WEB_ORIGIN` | The public address, such as `https://joblens.aryanx.dev`. Add `<WEB_ORIGIN>/api/v1/auth/google/callback` to the Google client as a redirect URI |
| `TRUST_PROXY` | The number of proxies in front of the API, so that rate limits see the real client IP |
| `EMAIL_FROM` | An address on a domain verified in Resend; otherwise reminders only reach your own address |
| `REDIS_URL` | On Railway, add `?family=0` so the Redis client can use its private network |

`NODE_ENV` and `WEB_DIST_DIR` are already set in the image.

## API overview

All paths start with `/api/v1`. Everything except health, Google sign-in, refresh and logout needs an access token.

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Check that the API is up |
| `GET /auth/google` | Start signing in; redirects to Google |
| `GET /auth/google/callback` | Google returns here; starts a session and redirects to the app |
| `POST /auth/refresh`, `/auth/logout` | Renew or end a session, using the refresh cookie |
| `GET /auth/me` | The signed-in user |
| `GET /applications` | List, with `status`, `q`, `limit` and `cursor` |
| `POST /applications` | Create |
| `GET`, `PATCH`, `DELETE /applications/:id` | Read with status history, update, delete |
| `GET`, `POST /applications/:id/reminders` | List or add reminders |
| `DELETE /applications/:id/reminders/:reminderId` | Delete a reminder |
| `GET`, `POST /applications/:id/analysis` | Read or run the AI analysis |
| `GET`, `PUT /resume` | Read or replace the resume text |

## Project structure

```
joblens/
├─ api/
│  ├─ prisma/          schema and migrations
│  ├─ src/
│  │  ├─ modules/      auth, applications, reminders, analysis
│  │  ├─ jobs/         queues and the functions that process jobs
│  │  ├─ ai/           LLM client, prompts, output schema
│  │  ├─ lib/          database, Redis, email and Google clients
│  │  ├─ middleware/   auth, validation, rate limits, errors
│  │  ├─ server.ts     starts the API
│  │  └─ worker.ts     starts the background worker
│  └─ tests/
├─ web/
│  └─ src/
│     ├─ features/     one folder per feature: pages, components, hooks
│     ├─ components/   shared UI
│     └─ lib/          API client, schemas, helpers
├─ Dockerfile          production image for the API and worker
└─ docker-compose.yml  local PostgreSQL and Redis
```

## Future improvements

**Product features**

- Kanban board with drag and drop
- Resume upload as a PDF, instead of pasted text
- Gmail sync to spot replies from companies
- Statistics page with response rates and time spent in each stage

**Accounts and testing**

- Account deletion
- Automated end-to-end tests in a real browser

## License

[MIT](LICENSE)
