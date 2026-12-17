# TripWise – Value-Driven, Constraint-Aware Trip Planning

Plans local and intercity trips under a budget and return deadline, compares the cheapest, best-experience and balanced options, and says whether spending more is worth it.

**All places, prices, schedules, weather and availability are demo data.** Nothing here is a real quote or booking.

## About

Most trip planners ask where you want to go. TripWise asks what is worth it. Give it a budget, a return deadline, a group size and what you enjoy, and it builds timed itineraries that respect all of those limits: opening hours, travel time between stops, crowds, weather and cost.

It returns three plans to compare: the **cheapest**, the **best experience** and a **balanced** one. Each plan gets a quality score and a plain explanation of why it was picked. Its experience-value analysis answers the real question, whether paying extra for an upgrade is worth it.

Beyond single trips it can plan with a group (merged preferences, fair choices, expense split), replan the rest of a day when something goes wrong, run what-if simulations, and suggest ideas when you are not sure what to do.

Built with React, Express, TypeScript and PostgreSQL. The planning engines are plain, tested functions, so every number can be traced back to a formula in [docs/optimization-design.md](docs/optimization-design.md).

## Run it

Needs Node 20+ and PostgreSQL 14+ (or just Docker).

```bash
docker compose up --build          # http://localhost:4000
```

Without Docker:

```bash
createuser -P tripwise             # password: tripwise
createdb -O tripwise tripwise

cd backend && npm install && cp .env.example .env   # set SESSION_SECRET
npm run db:setup && npm run dev    # API on :4000, Swagger on /docs

cd ../frontend && npm install && npm run dev   # http://localhost:5173
```

## Deploy on Render

Render's free plan allows one free database per account, so the blueprint uses an external PostgreSQL.

1. Create a free PostgreSQL database at [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy its connection string (it should end with `?sslmode=require`).
2. In Render choose **New > Blueprint**, select this repository, and paste the connection string when it asks for `DATABASE_URL`. `SESSION_SECRET` is generated for you.
3. After the first deploy opens, create an account on the site. The app runs migrations and loads the demo data on every start (existing data is kept).

The web service sleeps when idle, so the first request after a pause is slow. Sessions need HTTPS, which Render provides.

## Test

```bash
cd backend
npm test                                                   # unit + engine tests, no database needed
createdb -O tripwise tripwise_test
TEST_DATABASE_URL=postgres://tripwise:tripwise@localhost:5432/tripwise_test npm test   # adds API tests
```

## Layout

```
backend/   migrations/  src/{core, models, schemas, repositories, dependencies, modules, engines, services, seed, tests}
frontend/  src/{components, pages, features, hooks, services, types, utils}
docs/      architecture, database schema, API, optimisation design, test cases
```

## Stack: how the blueprint maps to PERN

The blueprint names a Python backend. This build uses the requested JavaScript stack with PostgreSQL.

| Blueprint | This build |
|---|---|
| FastAPI, Pydantic | Express, Zod |
| SQLAlchemy, Alembic | Knex (query builder and migrations) |
| NetworkX | Own Dijkstra / A* (`route_engine.ts`) |
| OR-Tools CP-SAT | Own search: exhaustive on short trips, beam search on long ones, knapsack DP for combinations |
| Pytest, FastAPI Swagger | Vitest, Swagger UI |
| React, TypeScript, Tailwind, React Leaflet, OpenStreetMap, PostgreSQL | Same |

## Known limits

- **Basic accounts only.** Email and password sign-in with a signed, HTTP-only session cookie. There is no email verification or password reset. Set `SESSION_SECRET` (16+ random characters) in production or everyone is signed out whenever the server restarts, and serve over HTTPS (set `NODE_ENV=production` so cookies are marked Secure).
- The optimiser searches a shortlist of about 22–26 strong, cheap and good-value candidates, not every record. Stop order uses nearest neighbour + 2-opt, trying other orders only when opening hours or showtimes fail.
- The trip date is recorded but does not change timetables, opening days or weather, which repeat daily.
- City bus and metro use a flat fare and fixed wait. Trips are limited to 4 days.
- Surprise Me, group and replanning results are best-found, not proven optimal.
- Map tiles come from the public OpenStreetMap server; follow its usage policy if you deploy.
