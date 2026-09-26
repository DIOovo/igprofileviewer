import "server-only";

import { neon } from "@neondatabase/serverless";

export interface DatabaseClient {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<T[]>;
}

class NeonDatabaseClient implements DatabaseClient {
  private readonly sql;

  constructor(connectionString: string) {
    this.sql = neon(connectionString);
  }

  async query<T extends Record<string, unknown>>(
    text: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return (await this.sql.query(text, params)) as T[];
  }
}

export function createDatabaseFromEnv(): DatabaseClient | null {
  const connectionString = process.env.DATABASE_URL?.trim();
  return connectionString ? new NeonDatabaseClient(connectionString) : null;
}
