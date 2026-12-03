import 'dotenv/config';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://zrm:zrm_local_password@localhost:5432/zrm' });
export const db = drizzle(pool, { schema });
