import { validateEnvironment } from './environment';

describe('validateEnvironment', () => {
  const env = { POSTGRES_PASSWORD: 'test', REDIS_PASSWORD: 'test' };

  it('uses local defaults and numeric ports', () => {
    expect(validateEnvironment(env)).toMatchObject({
      PORT: 3001,
      FRONTEND_URL: 'http://localhost:3000',
      REDIS_PORT: 6379,
      NODE_ENV: 'development',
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
  ])('rejects invalid %s', (key, value) => {
    expect(() => validateEnvironment({ ...env, [key]: value })).toThrow(key);
  });
});
