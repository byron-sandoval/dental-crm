import { validateEnvironment } from './environment';

describe('validateEnvironment', () => {
  const env = {
    POSTGRES_PASSWORD: 'test',
    REDIS_PASSWORD: 'test',
    AUTH0_DOMAIN: 'example.us.auth0.com',
    AUTH0_AUDIENCE: 'https://api.example.com/',
    AUTH0_M2M_CLIENT_ID: 'test',
    AUTH0_M2M_CLIENT_SECRET: 'test',
    AUTH0_M2M_AUDIENCE: 'https://example.us.auth0.com/api/v2/',
  };

  it('uses local defaults and numeric ports', () => {
    expect(validateEnvironment(env)).toMatchObject({
      PORT: 3001,
      FRONTEND_URL: 'http://localhost:3000',
      REDIS_PORT: 6379,
      NODE_ENV: 'development',
      AUTH0_DOMAIN: env.AUTH0_DOMAIN,
      AUTH0_AUDIENCE: env.AUTH0_AUDIENCE,
    });
  });

  it('supports a custom PostgreSQL port', () => {
    const config = validateEnvironment({ ...env, POSTGRES_PORT: '5434' });
    expect(new URL(config.DATABASE_URL).port).toBe('5434');
  });

  it.each([
    ['NODE_ENV', 'typo'],
    ['PORT', '3001abc'],
    ['FRONTEND_URL', 'http://localhost:3000/path'],
    ['POSTGRES_PASSWORD', ''],
    ['POSTGRES_PORT', '0'],
    ['DATABASE_URL', 'invalid'],
    ['REDIS_PASSWORD', ''],
    ['REDIS_HOST', ''],
    ['REDIS_PORT', '65536'],
    ['AUTH0_DOMAIN', ''],
    ['AUTH0_DOMAIN', 'https://example.us.auth0.com'],
    ['AUTH0_DOMAIN', 'example.us.auth0.com/path'],
    ['AUTH0_AUDIENCE', ''],
    ['AUTH0_AUDIENCE', 'http://api.example.com'],
    ['AUTH0_AUDIENCE', 'api.example.com'],
    ['AUTH0_M2M_CLIENT_ID', ''],
    ['AUTH0_M2M_CLIENT_SECRET', ''],
    ['AUTH0_M2M_AUDIENCE', 'https://other.example.com/api/v2/'],
  ])('rejects invalid %s', (key, value) => {
    expect(() => validateEnvironment({ ...env, [key]: value })).toThrow(key);
  });
});
