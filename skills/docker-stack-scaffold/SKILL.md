---
name: docker-stack-scaffold
description: Scaffold or extend Docker orchestration for the user's stack — docker-compose.yml (Postgres/pgvector + FastAPI/uv backend + Next.js frontend, optional LiveKit), multi-stage Dockerfiles, .env.example, and a self-hosted GitHub Actions deploy workflow. Use when containerizing a project, adding a service to compose, writing a Dockerfile, setting up local infra, or wiring deploy-on-push. Triggers on "dockerize this", "add a docker-compose service", "write a Dockerfile", "set up the stack", "add a deploy workflow".
metadata:
  type: project
  stack: docker compose + postgres/pgvector + uv + pnpm/npm + next.js standalone + github actions (self-hosted)
---

# Docker Stack Scaffold

Generate Docker infra matching the user's existing projects. Reference stacks: **ApexChatAgent** (`docker-compose.yml`, `my-agent/Dockerfile`, `agent-starter-react/Dockerfile`) is the most complete; **AIProjectManagement** (pgvector), **JewelAI** (Prisma/npm), **RealEstateAgent** (LiveKit + entrypoint dispatch) are variants. **Read the closest existing project first** and copy its idioms.

## docker-compose.yml conventions

- **Service names**: `db` (or `postgres`), `api`, `frontend`; add `migration`, `agent-worker`, `livekit` as the project needs.
- **Postgres**: `postgres:17-alpine` (plain) or `pgvector/pgvector:pg17` (when embeddings live in Postgres). Named volume `*-pgdata:/var/lib/postgresql/data`. Host port shifted to avoid clashes (`5433`/`5434`/`5436`).
- **Healthcheck on db**, and dependents wait on it:
  ```yaml
  db:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-apex}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB:-apex}
    volumes: [apex-pgdata:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-apex} -d ${POSTGRES_DB:-apex}"]
      interval: 10s
      timeout: 5s
      retries: 10
    ports: ["${POSTGRES_PORT:-5436}:5432"]
  api:
    build: { context: ./my-agent, dockerfile: Dockerfile }
    depends_on: { db: { condition: service_healthy } }
    command: sh -c "uv run alembic upgrade head && exec uv run src/api.py"
    environment:
      DATABASE_URL: postgresql+asyncpg://${POSTGRES_USER:-apex}:${POSTGRES_PASSWORD}@db:5432/${POSTGRES_DB:-apex}
    ports: ["${APEX_API_PORT:-8100}:8100"]
  ```
- **Migrations run on boot**: the `api` command chains `alembic upgrade head` before starting the server (or a dedicated `migration` service runs `prisma migrate deploy` first for Prisma projects).
- **Internal DNS**: services reach each other by name (`@db:5432`, `http://api:8100`); only `frontend`/`api` publish host ports. `DATABASE_URL` uses the service name inside the network, `localhost` on the host.
- **Env**: template with `${VAR:-default}`; use `env_file: .env` for large sets. Gate optional/legacy services (LiveKit, agent) behind Compose `profiles`.
- **Volumes** for anything that must survive redeploy: pgdata (named), plus bind mounts like `knowledge_base/`, `storage/chroma/`, `storage/media/`.

## Dockerfiles

**Python backend (uv, multi-stage)** — base `ghcr.io/astral-sh/uv:python${PYTHON_VERSION}-bookworm-slim`; `UV_COMPILE_BYTECODE=1`; `build` stage does `COPY pyproject.toml uv.lock ./ && uv sync --locked`; final stage copies `/app` from build, runs as a non-root `appuser` (uid 10001). Add ML/browser deps (Playwright, HF cache env) only where used. Reference: `my-agent/Dockerfile`.

**Next.js frontend (standalone output)** — `node:24-slim` (or `-alpine`), enable the right package manager (`corepack enable` for pnpm; `npm ci` / `package-lock.json` for JewelAI). Stages: `deps` (frozen-lockfile install with cache mount) → `build` (`NEXT_TELEMETRY_DISABLED=1`, `pnpm run build`) → `runtime` copying `.next/standalone` + `.next/static` + `public`, non-root `nextjs` user, `CMD ["node","server.js"]`. Requires `output: "standalone"` in `next.config`. Prisma projects run `npx prisma generate` (with a placeholder `DATABASE_URL`) before build and copy `prisma/` into runtime. Reference: `agent-starter-react/Dockerfile`, `JewelAI/Dockerfile`.

## .env.example

Always include and keep in sync with settings:
- `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` (+ `POSTGRES_PORT`), `DATABASE_URL`
- Provider keys as needed: `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`/`ELEVEN_API_KEY`, `DEEPGRAM_API_KEY`
- Auth/secrets: `SECRET_KEY`/`APP_SECRET_KEY`, `FERNET_KEY` (encryption at rest), `ADMIN_USERNAME`/`ADMIN_PASSWORD`, JWT settings
- App ports: `APEX_API_PORT`, `FRONTEND_PORT`, etc.
- RAG/jobs where relevant: `CRAWL_MAX_DEPTH/PAGES/TIMEOUT`, `JOBS_ENABLED`, `VISION_MODEL`, `EMBEDDING_MODEL`

Leave secret values blank; provide safe dev defaults for non-secrets.

## GitHub Actions deploy — `.github/workflows/deploy.yml`

The established pattern is **push-to-`deploy`-branch → self-hosted runner → clone-or-pull → `docker compose` up** (no registry push):

```yaml
on: { push: { branches: [deploy] } }
jobs:
  build-and-deploy:
    runs-on: self-hosted
    env: { REPO_DIR: /home/<user>/<project>, BRANCH: deploy }
    steps:
      - uses: actions/checkout@v4
      - name: Clone or pull latest
        run: |
          if [ -d "$REPO_DIR/.git" ]; then
            cd "$REPO_DIR" && git fetch origin $BRANCH && git checkout $BRANCH && git reset --hard origin/$BRANCH
          else
            git clone -b $BRANCH git@github.com:${{ github.repository }}.git "$REPO_DIR"
          fi
      - name: Build & deploy
        run: cd "$REPO_DIR" && docker compose build && docker compose up -d --remove-orphans && docker image prune -f
```

Some projects delegate to a `deploy.sh` (zero-downtime) and ensure `.env.production` from `.env.production.example` first (JewelAI).

## Checklist

- [ ] Copied idioms from the closest existing project
- [ ] db healthcheck; dependents use `depends_on: condition: service_healthy`
- [ ] Migrations run on boot (compose command or migration service)
- [ ] Multi-stage Dockerfiles, locked deps, non-root user, Next.js `standalone`
- [ ] `.env.example` complete, secrets blank, matches settings class
- [ ] `deploy.yml` on `deploy` branch, self-hosted, clone-or-pull + compose up
