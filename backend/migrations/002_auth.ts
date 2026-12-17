import type { Knex } from 'knex';

export async function up(k: Knex) {
  await k.schema.alterTable('users', (t) => { t.string('password_hash'); t.timestamp('created_at').defaultTo(k.fn.now()); });
  // Who besides the creator may open a trip (people who joined a group with its invite code).
  await k.schema.createTable('trip_access', (t) => {
    t.integer('trip_id').notNullable().references('id').inTable('trips').onDelete('CASCADE');
    t.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.primary(['trip_id', 'user_id']);
  });
  await k.schema.alterTable('simulation_runs', (t) => { t.integer('user_id').references('id').inTable('users').onDelete('CASCADE').index(); });
}

export async function down(k: Knex) {
  await k.schema.alterTable('simulation_runs', (t) => { t.dropColumn('user_id'); });
  await k.schema.dropTable('trip_access');
  await k.schema.alterTable('users', (t) => { t.dropColumn('password_hash'); t.dropColumn('created_at'); });
}
