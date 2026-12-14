import { databaseUrl } from './database-url';

jest.mock('dotenv', () => ({ config: jest.fn() }));

describe('databaseUrl', () => {
  beforeEach(() => {
    jest.replaceProperty(process, 'env', {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses an explicit connection string when provided', () => {
    process.env.DATABASE_URL = 'postgresql://localhost/test';
    process.env.POSTGRES_PASSWORD = 'unused';
    expect(databaseUrl()).toBe('postgresql://localhost/test');
  });

  it('encodes special characters in the local password', () => {
    process.env.POSTGRES_PASSWORD = 'a@b:/#';
    expect(databaseUrl()).toBe(
      'postgresql://postgres:a%40b%3A%2F%23@127.0.0.1:5433/dental_crm',
    );
  });

  it('allows client generation without credentials', () => {
    expect(databaseUrl()).toBeUndefined();
  });
});
