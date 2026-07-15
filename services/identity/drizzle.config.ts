import type { Config } from 'drizzle-kit';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { URL } from 'url';

dotenv.config({ path: path.join(__dirname, '.env') });

const dbUrl = new URL(process.env.DATABASE_URL!);
const useSSL = process.env.DATABASE_SSL === 'true';

export default {
  schema: path.join(__dirname, 'src/database/schema.ts').split(path.sep).join('/'),
  out: path.join(__dirname, 'src/database/migrations').split(path.sep).join('/'),
  dialect: 'postgresql',
  dbCredentials: {
    host: dbUrl.hostname,
    port: parseInt(dbUrl.port || '5432'),
    user: decodeURIComponent(dbUrl.username),
    password: decodeURIComponent(dbUrl.password),
    database: dbUrl.pathname.slice(1),
    ssl: useSSL ? 'require' : false,
  },
  verbose: true,
  strict: true,
} satisfies Config;
