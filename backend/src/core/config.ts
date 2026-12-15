import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://tripwise:tripwise@localhost:5432/tripwise',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
