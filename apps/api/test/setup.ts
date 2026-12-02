process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  'postgresql://campagent:campagent@localhost:5432/campagent_test';
process.env.JWT_SECRET = 'test-secret-test-secret';
process.env.JWT_EXPIRES_IN = '1h';
process.env.AUTH_DEV_LOGIN = 'true';
process.env.NODE_ENV = 'test';
process.env.WEB_ORIGIN = 'http://localhost:3000';
process.env.UPLOAD_DIR = '/tmp/campagent-test-uploads';
process.env.API_PORT = '0';
process.env.GOOGLE_CLIENT_ID = '';
process.env.GOOGLE_CLIENT_SECRET = '';
process.env.GOOGLE_CALLBACK_URL = 'http://localhost:3001/auth/google/callback';
