import { DynamicModule, Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

export const DATABASE_TOKEN = 'DATABASE';

/**
 * Misma configuración de conexión que `backend/src/database/database.module.ts`,
 * parametrizada por el schema propio de cada microservicio (cada uno posee solo
 * sus tablas, a diferencia del monolito que compartía un único schema).
 */
@Global()
@Module({})
export class DatabaseModule {
  static forRoot(schema: Record<string, unknown>): DynamicModule {
    return {
      module: DatabaseModule,
      global: true,
      providers: [
        {
          provide: DATABASE_TOKEN,
          inject: [ConfigService],
          useFactory: (config: ConfigService) => {
            const pool = new Pool({
              connectionString: config.getOrThrow<string>('DATABASE_URL'),
              max: 20,
              idleTimeoutMillis: 30_000,
              connectionTimeoutMillis: 2000,
              ssl: config.get('DATABASE_SSL') === 'true' ? { rejectUnauthorized: false } : false,
            });
            return drizzle(pool, { schema });
          },
        },
      ],
      exports: [DATABASE_TOKEN],
    };
  }
}
