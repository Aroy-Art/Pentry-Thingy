# Pentry Thingy

Bun + Next.js 16 + self-hosted Convex (Docker, Postgres) + Convex Auth (username/password).

## Stack

| Piece                                                | Where                                               |
| ---------------------------------------------------- | --------------------------------------------------- |
| Next.js app (App Router, Tailwind 4, React Compiler) | `src/`                                              |
| Convex functions, schema                             | `convex/`                                           |
| Convex backend, dashboard, Postgres                  | `docker/docker-compose.yml`                         |
| Auth server wiring (route handlers, proxy)           | `src/lib/auth.ts`, `src/app/auth/*`, `src/proxy.ts` |

Ports (chosen to not clash with other local Convex stacks):

| Service             | URL                   |
| ------------------- | --------------------- |
| Convex API          | http://127.0.0.1:3220 |
| Convex HTTP actions | http://127.0.0.1:3221 |
| Convex dashboard    | http://127.0.0.1:6792 |
| Next.js             | http://localhost:3000 |

## First-time setup

```sh
bun install

# Convex backend
cp docker/.env.example docker/.env
sed -i "s/^INSTANCE_SECRET=.*/INSTANCE_SECRET=$(openssl rand -hex 32)/" docker/.env
sed -i "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 24)/" docker/.env
bun run db:up

# App env
cp .env.example .env.local
bun run db:admin-key   # paste into CONVEX_SELF_HOSTED_ADMIN_KEY in .env.local
```

## Develop

Two terminals:

```sh
bun run dev:convex   # watches convex/, pushes functions, regenerates convex/_generated
bun run dev          # Next.js
```

Open http://localhost:3000. Unauthenticated requests redirect to `/login`.
Dashboard login uses the same admin key.

## Formatting

[Biome](https://biomejs.dev) formats the code (2 spaces, double quotes, semicolons,
100 columns) and sorts imports. ESLint still does the linting.

```sh
bun run format         # format and sort imports in place
bun run format:check   # check only, fails if anything is unformatted
```

VS Code: install the recommended Biome extension (`biomejs.biome`). The repo's
`.vscode/settings.json` formats on save. Other editors: see
https://biomejs.dev/guides/editors/first-party-extensions/.

Run `bun run format` after `shadcn add`: the CLI writes components in its own style.

## Auth

Convex Auth 2.x, `usernamePassword` method. Fully local, no email provider.

- `convex/auth.ts` — core + method setup, exports the session/sign-in mutations
- `convex/users.ts` — `createUser` / `onSignIn` callbacks, `viewer` query
- `convex/auth.config.ts` — accepts tokens signed by the deployment's own key
- `src/lib/auth.ts` — `signIn` allowlist for the Next auth proxy; add new
  sign-in mutations here when adding methods
- `src/proxy.ts` — refreshes sessions and gates routes

Tokens are signed with the deployment key (no `JWT_PRIVATE_KEY`/`JWKS` env vars).
Refresh token lives in an httpOnly cookie; cookies are `Secure` in production builds.

Server-side checks: `isAuthenticatedNextjs()` / `convexAuthNextjsAccessToken()`
from `@/lib/auth`. Convex functions: `getAuthUserId(ctx)`.

## Receipt OCR

`/receipts` uploads photos to Convex storage; `convex/extract.ts` sends each one
to Ollama (`ollama` service, ROCm) running `qwen3-vl:8b-instruct-q8_0` with a
JSON-schema-constrained response. ~10 GB VRAM; first request after idle loads
the model (~1 min), then ~5 s per receipt.

**Ollama is optional.** It needs a GPU with ~12 GB VRAM (ROCm image, AMD), so it
is off by default. Without it the rest of the app works; receipts just end in an
error ("Receipt reading unavailable…").

- To run it: set `COMPOSE_PROFILES=ollama` in `docker/.env`, then `bun run db:up`.
  That also starts `ollama-pull`, which downloads the model once
- To use an Ollama running elsewhere instead: `bunx convex env set OLLAMA_URL http://<host>:11434`
  (that Ollama must listen on the network, not just localhost)
- Override the model from Convex: `bunx convex env set RECEIPT_MODEL …`
- `OLLAMA_MODELS_DIR` in `docker/.env` moves the weights off the Docker disk

## Notes

- `docker/` `loopback` service: the backend validates tokens by fetching its own
  JWKS from `CONVEX_CLOUD_ORIGIN`, but always listens on 3210 inside the
  container. The sidecar forwards `API_PORT` → 3210 in the backend's network
  namespace. Idle when `API_PORT=3210`.
- Data lives in named volumes `pentry-convex_convex-data` and
  `pentry-convex_postgres-data`. `docker compose down -v` wipes them.
- `INSTANCE_NAME` and `POSTGRES_DB` must match (`-` → `_`). Pick once.
- TypeScript pinned to 6.x: typescript-eslint doesn't support TS 7 yet.
