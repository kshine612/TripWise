import knex from 'knex';
import pg from 'pg';
import { config } from './config';

pg.types.setTypeParser(1700, Number); // NUMERIC -> number
pg.types.setTypeParser(20, Number);   // BIGINT  -> number

export const db = knex({ client: 'pg', connection: config.databaseUrl, pool: { min: 0, max: 10 } });
