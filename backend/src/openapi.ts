/** OpenAPI description served by Swagger UI at /docs. */
const routes: [string, string, string, string][] = [
  ['post','/auth/register','Auth','Create an account and sign in'], ['post','/auth/login','Auth','Sign in (sets a session cookie)'], ['post','/auth/logout','Auth','Sign out'], ['get','/auth/me','Auth','The signed-in user'],
  ['post','/users','Users','Register (same as /auth/register)'], ['get','/users/{user_id}','Users','Get your own account'], ['put','/users/{user_id}/preferences','Users','Save preferences'], ['get','/users/{user_id}/preferences','Users','Get preferences'],
  ['post','/trips','Trips','Create a trip'], ['get','/trips','Trips','List saved trips'], ['get','/trips/{trip_id}','Trips','Get a trip with itineraries'], ['put','/trips/{trip_id}','Trips','Update a trip'], ['delete','/trips/{trip_id}','Trips','Delete a trip'],
  ['get','/locations/nearby','Discovery','Nearby places (lat, lng, radiusKm, kind)'], ['get','/cities','Discovery','Demo cities'], ['get','/experiences','Discovery','Bookable experiences in a city'], ['get','/hotels','Discovery','Hotels'], ['get','/activities','Discovery','Activities'], ['get','/theatres','Discovery','Theatre shows'], ['get','/restaurants','Discovery','Restaurants'], ['get','/attractions','Discovery','Attractions and shopping'],
  ['post','/budget/estimate','Budget and transport','Estimate expenses'], ['post','/transport/estimate','Budget and transport','Estimate one mode'], ['post','/routes/calculate','Budget and transport','Order stops and measure a route'], ['post','/transport/compare','Budget and transport','Compare all modes'],
  ['post','/planner/auto','Planning','Three optimised alternatives'], ['post','/planner/manual','Planning','Recalculate manual selections'], ['post','/planner/validate','Planning','Check feasibility'], ['post','/planner/surprise','Planning','Surprise Me'], ['get','/itineraries/{id}','Planning','Get an itinerary'], ['put','/itineraries/{id}','Planning','Edit an itinerary'], ['post','/itineraries/{id}/feedback','Planning','Rate a recommendation'],
  ['post','/experience/evaluate','Intelligence','Score experiences'], ['post','/experience/compare','Intelligence','Compare combinations'], ['post','/optimizer/generate','Intelligence','Generate plans'], ['post','/optimizer/rank','Intelligence','Rank feasible plans'], ['post','/recommendations/explain','Intelligence','Explain a plan'], ['post','/quality/evaluate','Intelligence','Trip Quality Score'],
  ['post','/groups','Groups','Create a group'], ['get','/groups/{id}','Groups','Get by id or invite code'], ['post','/groups/{id}/members','Groups','Join a group'], ['put','/groups/{id}/preferences','Groups','Update preferences'], ['post','/groups/{id}/vote','Groups','Vote'], ['post','/groups/{id}/optimize','Groups','Optimise with fairness'], ['get','/groups/{id}/expenses','Groups','Expense split'],
  ['post','/simulations','Simulation and replanning','Run a what-if'], ['get','/simulations/{id}','Simulation and replanning','Get a simulation'], ['get','/replanning/scenarios','Simulation and replanning','Mock disruption scenarios'], ['post','/replanning/disrupt','Simulation and replanning','Preview a disruption'], ['post','/replanning/optimize','Simulation and replanning','Apply a replanned itinerary'],
];

const sample = { origin: { name: 'Home', lat: 23.03, lng: 72.56, city: 'Ahmedabad' }, budget: 2000, people: 2, date: '2026-12-20', startTime: '11:00', returnDeadline: '16:00', interests: { adventure: 100 } };

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'TripWise API', version: '1.0.0', description: 'All prices, places and schedules are DEMO data.' },
  servers: [{ url: '/api/v1' }],
  paths: routes.reduce<Record<string, Record<string, unknown>>>((paths, [method, path, tag, summary]) => {
    const parameters = [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    const body = method === 'post' || method === 'put'
      ? { requestBody: { content: { 'application/json': { schema: { type: 'object' }, ...(['/planner/auto', '/trips', '/planner/surprise', '/optimizer/generate'].includes(path) ? { example: sample } : {}) } } } } : {};
    (paths[path] ??= {})[method] = { tags: [tag], summary, parameters, ...body, responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' } } };
    return paths;
  }, {}),
};
