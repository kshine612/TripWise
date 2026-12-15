import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { db } from './database';

const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
await db.migrate.latest({ directory, loadExtensions: ['.ts'] });
console.log('Migrations applied.');
await db.destroy();
