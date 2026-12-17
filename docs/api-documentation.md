# API

Base `/api/v1`. Interactive docs at `/docs`. Everything except sign-in and the demo catalog (hotels, activities, theatres, restaurants, attractions, cities, experiences, nearby) needs a session cookie from `/auth/login` or `/auth/register`; otherwise 401. Trips, itineraries, simulations and preferences belong to their owner: other users get 404. Groups open by invite code, which grants access. Errors return `{ error, details }` with 400, 404 or 500.

```
POST   /api/v1/users                               Create a user
GET    /api/v1/users/{user_id}                     Get a user
PUT    /api/v1/users/{user_id}/preferences         Save preferences
GET    /api/v1/users/{user_id}/preferences         Get preferences
POST   /api/v1/trips                               Create a trip
GET    /api/v1/trips                               List saved trips
GET    /api/v1/trips/{trip_id}                     Get a trip with itineraries
PUT    /api/v1/trips/{trip_id}                     Update a trip
DELETE /api/v1/trips/{trip_id}                     Delete a trip
GET    /api/v1/locations/nearby                    Nearby places (lat, lng, radiusKm, kind)
GET    /api/v1/cities                              Demo cities
GET    /api/v1/experiences                         Bookable experiences in a city
GET    /api/v1/hotels                              Hotels
GET    /api/v1/activities                          Activities
GET    /api/v1/theatres                            Theatre shows
GET    /api/v1/restaurants                         Restaurants
GET    /api/v1/attractions                         Attractions and shopping
POST   /api/v1/budget/estimate                     Estimate expenses
POST   /api/v1/transport/estimate                  Estimate one mode
POST   /api/v1/routes/calculate                    Order stops and measure a route
POST   /api/v1/transport/compare                   Compare all modes
POST   /api/v1/planner/auto                        Three optimised alternatives
POST   /api/v1/planner/manual                      Recalculate manual selections
POST   /api/v1/planner/validate                    Check feasibility
POST   /api/v1/planner/surprise                    Surprise Me
GET    /api/v1/itineraries/{id}                    Get an itinerary
PUT    /api/v1/itineraries/{id}                    Edit an itinerary
POST   /api/v1/itineraries/{id}/feedback           Rate a recommendation
POST   /api/v1/experience/evaluate                 Score experiences
POST   /api/v1/experience/compare                  Compare combinations
POST   /api/v1/optimizer/generate                  Generate plans
POST   /api/v1/optimizer/rank                      Rank feasible plans
POST   /api/v1/recommendations/explain             Explain a plan
POST   /api/v1/quality/evaluate                    Trip Quality Score
POST   /api/v1/groups                              Create a group
GET    /api/v1/groups/{id}                         Get by id or invite code
POST   /api/v1/groups/{id}/members                 Join a group
PUT    /api/v1/groups/{id}/preferences             Update preferences
POST   /api/v1/groups/{id}/vote                    Vote
POST   /api/v1/groups/{id}/optimize                Optimise with fairness
GET    /api/v1/groups/{id}/expenses                Expense split
POST   /api/v1/simulations                         Run a what-if
GET    /api/v1/simulations/{id}                    Get a simulation
GET    /api/v1/replanning/scenarios                Mock disruption scenarios
POST   /api/v1/replanning/disrupt                  Preview a disruption
POST   /api/v1/replanning/optimize                 Apply a replanned itinerary
```

## Contracts

`TripRequest` (planner and trip endpoints):

```json
{ "origin": {"name":"Home","lat":23.03,"lng":72.56,"city":"Ahmedabad"}, "destination": null,
  "budget": 2000, "people": 2, "date": "2026-12-20", "startTime": "11:00", "returnDeadline": "16:00", "days": 1,
  "interests": {"adventure": 100}, "transport": "any", "accommodation": "none",
  "advanced": {"food":"any","pace":"normal","premiumWillingness":0.5,"avoid":[]} }
```

- `POST /planner/auto` → `{ tripId, code, feasible, plans[{key,label,itinerary}], alternatives[], upgrade, extraSpend, notices[], infeasibility[] }`
- `POST /planner/manual` `{ request, selections:{experienceKeys[], hotelId?, transportMode?, restaurantIds?}, save? }`
- `POST /simulations` `{ request, changes:{budgetDelta?, startShiftMinutes?, deadlineShiftMinutes?, peopleDelta?, transport?, replaceActivity?, hotelUpgrade?}, planKey? }`
- `POST /replanning/disrupt|optimize` `{ itineraryId, disruption:{type, stopIndex?, delayMinutes?, amount?, newDeadline?, condition?} }`
- `POST /groups/{id}/members` `{ name, budget, interests, transport?, food?, dislikes?, flexibility? }`

Exact validation rules are in `backend/src/schemas/index.ts`.
