/* eslint-disable @typescript-eslint/no-base-to-string */
/**
 * Validates environment variables at boot. The API refuses to start when a
 * required secret is missing, instead of silently falling back to a default.
 */
export interface AppEnv {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  CORS_ORIGINS: string;
  WEB_APP_URL: string;
}

const MIN_SECRET_LENGTH = 32;

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const errors: string[] = [];

  const databaseUrl = String(config.DATABASE_URL ?? '');
  if (!databaseUrl) {
    errors.push('DATABASE_URL is required');
  } else if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    errors.push('DATABASE_URL must be a PostgreSQL connection string');
  }

  const jwtSecret = String(config.JWT_SECRET ?? '');
  if (!jwtSecret) {
    errors.push('JWT_SECRET is required');
  } else if (jwtSecret.length < MIN_SECRET_LENGTH) {
    errors.push(`JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n - ${errors.join('\n - ')}\n` +
        'See .env.example at the repository root.',
    );
  }

  return {
    ...config,
    NODE_ENV: String(config.NODE_ENV ?? 'development'),
    PORT: Number(config.PORT ?? 3001),
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: String(config.JWT_EXPIRES_IN ?? '2h'),
    CORS_ORIGINS: String(config.CORS_ORIGINS ?? 'http://localhost:3000'),
    WEB_APP_URL: String(config.WEB_APP_URL ?? 'http://localhost:3000'),
  };
}
