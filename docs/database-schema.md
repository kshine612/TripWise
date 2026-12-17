# Database schema

Defined in `backend/migrations/001_initial.ts`. 33 tables (migrations `001_initial` and `002_auth`).

- **Source data:** `locations` with category tables `hotels`, `activities` (+`activity_attributes`), `theatres` (one row per show), `restaurants`, `attractions` (sightseeing and shopping); `transport_options`, `transport_schedules`, `route_connections`; `crowd_forecasts`, `weather_conditions`, `disruption_scenarios`.
- **User input:** `users`, `user_preferences`, `preference_weights`, `trips`, `trip_members`, `member_preferences`, `trip_votes`, `user_feedback`, `trip_access` (who besides the creator may open a trip: people who joined a group by its invite code).
- **Calculated results and snapshots:** `itineraries` (full JSON snapshot), `itinerary_stops`, `itinerary_costs`, `itinerary_transport_legs`, `itinerary_recommendations`, `itinerary_comparisons`, `itinerary_score_breakdowns`, `experience_evaluations`, `expense_shares`, `disruptions`, `simulation_runs`.

Relationships: `locations 1—N` each category table; `trips 1—N itineraries 1—N stops/costs/legs`; `trips 1—N trip_members 1—1 member_preferences`.

Calculated values never overwrite source data. `npm run db:seed -- --force` reloads the catalog; it also clears the normalised rows that point at catalog records (itinerary snapshots stay).
