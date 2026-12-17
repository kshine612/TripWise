# Architecture

A modular monolith.

```
React (Vite) ── REST /api/v1 ──> Express modules ──> services ──> engines (pure functions)
                                       │                             ▲
                                       └──> repositories ──> PostgreSQL ──> Catalog (cached in memory)
```

- **modules/** HTTP routes, one folder per resource. Validate with `schemas/`, then call a service or engine.
- **services/** orchestration: planning + persistence, simulation, Surprise Me, manual planning.
- **engines/** no I/O. They take a `Catalog` and a `TripRequest`, so they are testable without a database.

| Engine | Responsibility |
|---|---|
| budget | fuel, cab, ticket and hotel formulas; budget validation |
| route | haversine, route graph, Dijkstra/A*, nearest neighbour + 2-opt, multimodal journeys |
| time | opening hours, showtimes, crowd and weather lookups |
| experience | weighted score, value per ₹100, incremental value, knapsack DP |
| optimization | the full pipeline and three alternatives |
| group | preference aggregation, max-min fairness, expense split |
| replanning | re-optimise remaining stops after a disruption |
| quality | Trip Quality Score |

Authentication (`core/auth.ts`): passwords hashed with scrypt, sessions are HMAC-signed tokens in an HTTP-only SameSite=Lax cookie, sign-in is throttled to 10 failures per 15 minutes per address and email. Ownership is checked in the repositories (`getTripFor`, `getItineraryFor`).

The catalog is loaded once per process; restart after re-seeding. The engines run synchronously, so for heavy traffic move planning to worker threads.
