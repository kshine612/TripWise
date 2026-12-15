import type { Knex } from 'knex';

const TABLES = ['users','user_preferences','trips','trip_members','member_preferences','locations','hotels','activities','activity_attributes','theatres','restaurants','attractions','transport_options','transport_schedules','route_connections','itineraries','itinerary_stops','itinerary_costs','itinerary_transport_legs','itinerary_recommendations','itinerary_comparisons','itinerary_score_breakdowns','experience_evaluations','preference_weights','trip_votes','expense_shares','disruptions','simulation_runs','crowd_forecasts','weather_conditions','disruption_scenarios','user_feedback'];

export async function up(k: Knex) {
  const money = (t: Knex.CreateTableBuilder, c: string) => { t.integer(c).notNullable().defaultTo(0); };
  const fk = (t: Knex.CreateTableBuilder, col: string, table: string, nullable = false) => {
    const c = t.integer(col).references('id').inTable(table).onDelete('CASCADE').index();
    if (!nullable) c.notNullable();
  };
  const table = async (name: string, build: (t: Knex.CreateTableBuilder) => void) => { await k.schema.createTable(name, build); };

  await table('users', (t) => { t.increments(); t.string('name').notNullable(); t.string('email').notNullable().unique(); });
  await table('user_preferences', (t) => { t.increments(); fk(t, 'user_id', 'users'); t.jsonb('interests').notNullable(); t.jsonb('weights'); t.jsonb('preferences'); t.unique(['user_id']); });
  await table('trips', (t) => {
    t.increments(); fk(t, 'creator_id', 'users', true); money(t, 'budget'); t.string('start_time').notNullable(); t.string('deadline').notNullable();
    t.string('status').notNullable().defaultTo('draft'); t.string('code', 8).unique(); t.jsonb('request').notNullable(); t.timestamp('created_at').defaultTo(k.fn.now());
  });
  await table('trip_members', (t) => { t.increments(); fk(t, 'trip_id', 'trips'); fk(t, 'user_id', 'users'); t.string('role').notNullable().defaultTo('member'); t.unique(['trip_id', 'user_id']); });
  await table('member_preferences', (t) => { t.increments(); fk(t, 'trip_member_id', 'trip_members'); money(t, 'budget'); t.jsonb('interests').notNullable(); t.jsonb('constraints').notNullable(); t.unique(['trip_member_id']); });
  await table('locations', (t) => {
    t.integer('id').primary(); t.string('name').notNullable(); t.string('kind').notNullable().index(); t.string('address').notNullable();
    t.double('latitude').notNullable(); t.double('longitude').notNullable(); t.string('city').notNullable().index();
    t.integer('opens').notNullable(); t.integer('closes').notNullable(); t.double('reliability').notNullable();
    t.integer('popularity').notNullable(); t.boolean('wheelchair').notNullable(); t.boolean('is_demo').notNullable().defaultTo(true);
  });
  await table('hotels', (t) => { t.integer('id').primary(); fk(t, 'location_id', 'locations'); money(t, 'room_price'); t.integer('capacity').notNullable(); t.jsonb('meal_inclusions').notNullable(); t.integer('comfort').notNullable(); t.integer('quality').notNullable(); });
  await table('activities', (t) => { t.integer('id').primary(); fk(t, 'location_id', 'locations'); t.string('category').notNullable(); money(t, 'price'); t.integer('premium_price'); t.integer('duration').notNullable(); t.integer('quality').notNullable(); });
  await table('activity_attributes', (t) => { t.increments(); fk(t, 'activity_id', 'activities'); t.integer('intensity').notNullable(); t.integer('uniqueness').notNullable(); t.integer('group_suitability').notNullable(); t.boolean('indoor').notNullable(); t.jsonb('tags').notNullable(); });
  await table('theatres', (t) => { t.integer('id').primary(); fk(t, 'location_id', 'locations'); t.string('movie').notNullable(); t.integer('showtime').notNullable(); money(t, 'ticket_price'); t.integer('duration').notNullable(); t.integer('quality').notNullable(); });
  await table('restaurants', (t) => { t.integer('id').primary(); fk(t, 'location_id', 'locations'); t.string('cuisine').notNullable(); money(t, 'average_cost'); t.jsonb('food_types').notNullable(); t.integer('quality').notNullable(); });
  await table('attractions', (t) => { t.integer('id').primary(); fk(t, 'location_id', 'locations'); t.string('category').notNullable(); money(t, 'entry_fee'); t.integer('duration').notNullable(); t.integer('quality').notNullable(); t.integer('uniqueness').notNullable(); t.boolean('indoor').notNullable(); });
  await table('transport_options', (t) => { t.integer('id').primary(); t.string('mode').notNullable(); t.string('name').notNullable(); t.string('pricing_model').notNullable(); t.double('reliability').notNullable(); t.jsonb('params').notNullable(); });
  await table('transport_schedules', (t) => { t.integer('id').primary(); fk(t, 'option_id', 'transport_options'); fk(t, 'origin_id', 'locations'); fk(t, 'destination_id', 'locations'); t.integer('departure').notNullable(); t.integer('arrival').notNullable(); money(t, 'fare'); });
  await table('route_connections', (t) => { t.increments(); fk(t, 'origin_id', 'locations'); fk(t, 'destination_id', 'locations'); t.double('distance').notNullable(); t.integer('duration').notNullable(); });
  await table('itineraries', (t) => { t.increments(); fk(t, 'trip_id', 'trips'); t.string('type').notNullable(); t.double('score').notNullable(); money(t, 'total_cost'); t.boolean('feasible').notNullable(); t.jsonb('snapshot').notNullable(); t.timestamp('created_at').defaultTo(k.fn.now()); });
  await table('itinerary_stops', (t) => { t.increments(); fk(t, 'itinerary_id', 'itineraries'); fk(t, 'location_id', 'locations'); t.integer('sequence').notNullable(); t.integer('arrival').notNullable(); t.integer('departure').notNullable(); });
  await table('itinerary_costs', (t) => { t.increments(); fk(t, 'itinerary_id', 'itineraries'); t.string('category').notNullable(); money(t, 'amount'); fk(t, 'member_id', 'trip_members', true); });
  await table('itinerary_transport_legs', (t) => { t.increments(); fk(t, 'itinerary_id', 'itineraries'); t.string('mode').notNullable(); fk(t, 'origin_id', 'locations', true); fk(t, 'destination_id', 'locations', true); money(t, 'cost'); });
  await table('itinerary_recommendations', (t) => { t.increments(); fk(t, 'itinerary_id', 'itineraries'); t.text('reason').notNullable(); fk(t, 'alternative_id', 'itineraries', true); });
  await table('itinerary_comparisons', (t) => { t.increments(); fk(t, 'trip_id', 'trips'); t.jsonb('comparison').notNullable(); });
  await table('itinerary_score_breakdowns', (t) => { t.increments(); fk(t, 'itinerary_id', 'itineraries'); t.string('dimension').notNullable(); t.double('value').notNullable(); });
  await table('experience_evaluations', (t) => { t.increments(); fk(t, 'trip_id', 'trips'); t.string('experience_key').notNullable(); t.double('score').notNullable(); t.jsonb('features').notNullable(); });
  await table('preference_weights', (t) => { t.increments(); fk(t, 'user_id', 'users'); t.string('factor').notNullable(); t.double('weight').notNullable(); t.unique(['user_id', 'factor']); });
  await table('trip_votes', (t) => { t.increments(); fk(t, 'trip_id', 'trips'); fk(t, 'member_id', 'trip_members'); fk(t, 'option_id', 'itineraries'); t.integer('vote').notNullable(); t.unique(['member_id', 'option_id']); });
  await table('expense_shares', (t) => { t.increments(); fk(t, 'itinerary_id', 'itineraries'); fk(t, 'member_id', 'trip_members'); money(t, 'shared'); money(t, 'individual'); });
  await table('disruptions', (t) => { t.increments(); fk(t, 'trip_id', 'trips'); t.string('type').notNullable(); t.integer('affected_stop'); t.integer('delay'); t.jsonb('payload').notNullable(); });
  await table('simulation_runs', (t) => { t.increments(); fk(t, 'trip_id', 'trips', true); t.jsonb('input_changes').notNullable(); t.jsonb('output_snapshot').notNullable(); t.timestamp('created_at').defaultTo(k.fn.now()); });
  await table('crowd_forecasts', (t) => { t.increments(); fk(t, 'location_id', 'locations'); t.integer('from_min').notNullable(); t.integer('to_min').notNullable(); t.integer('level').notNullable(); });
  await table('weather_conditions', (t) => { t.increments(); t.string('city').notNullable(); t.integer('from_min').notNullable(); t.integer('to_min').notNullable(); t.string('condition').notNullable(); });
  await table('disruption_scenarios', (t) => { t.integer('id').primary(); t.string('name').notNullable(); t.string('type').notNullable(); t.jsonb('params').notNullable(); });
  await table('user_feedback', (t) => { t.increments(); fk(t, 'user_id', 'users', true); fk(t, 'itinerary_id', 'itineraries'); t.integer('rating').notNullable(); t.text('comment'); });
}

export async function down(k: Knex) {
  for (const t of [...TABLES].reverse()) await k.raw('DROP TABLE IF EXISTS ?? CASCADE', [t]);
}
