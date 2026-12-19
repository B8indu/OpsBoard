const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../app');
const User = require('../models/User');
const {
  connectTestDB,
  clearTestDB,
  closeTestDB,
  registerAndGetToken,
} = require('./setup');

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

describe('Auth API (/api/auth)', () => {
  test('registers a new user, hashes password, and omits password from response', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: '  Alice Dev  ',
      email: '  Alice@Example.com ',
      password: 'password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user).toMatchObject({
      name: 'Alice Dev',
      email: 'alice@example.com',
    });
    expect(res.body.data.user.password).toBeUndefined();

    const storedUser = await User.findById(res.body.data.user._id).select('+password');
    expect(storedUser.password).not.toBe('password123');
    expect(storedUser.password.startsWith('$2')).toBe(true);
  });

  test('rejects duplicate email registration with 409', async () => {
    await registerAndGetToken(app, { email: 'alice@example.com' });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Two',
      email: 'ALICE@example.com',
      password: 'password456',
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/already exists/i);
  });

  test('returns 400 validation errors on invalid registration data', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
    const fields = res.body.errors.map((err) => err.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  test('logs in an existing user with valid credentials', async () => {
    await registerAndGetToken(app, {
      email: 'alice@example.com',
      password: 'password123',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'password123',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('alice@example.com');
    expect(res.body.data.user.password).toBeUndefined();
  });

  test('returns 401 for wrong password or unknown email', async () => {
    await registerAndGetToken(app, {
      email: 'alice@example.com',
      password: 'password123',
    });

    const wrongPassRes = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'wrongpassword',
    });

    const unknownEmailRes = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'password123',
    });

    expect(wrongPassRes.status).toBe(401);
    expect(unknownEmailRes.status).toBe(401);
    expect(wrongPassRes.body.message).toBe(unknownEmailRes.body.message);
  });

  test('returns 400 validation errors on invalid login payload', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'bad-email',
      password: '',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
  });

  test('returns current user on GET /api/auth/me with valid token', async () => {
    const { token, user } = await registerAndGetToken(app);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user._id).toBe(user._id);
    expect(res.body.data.user.password).toBeUndefined();
  });

  test('blocks unauthorized access with missing, invalid, or wrongly signed tokens', async () => {
    const missingRes = await request(app).get('/api/auth/me');
    expect(missingRes.status).toBe(401);

    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(invalidRes.status).toBe(401);

    const fakeToken = jwt.sign({ id: '507f1f77bcf86cd799439011' }, 'wrong-secret');
    const wrongSigRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fakeToken}`);
    expect(wrongSigRes.status).toBe(401);
  });

  test('returns 404 for unknown routes and 400 for malformed JSON', async () => {
    const notFoundRes = await request(app).get('/api/does-not-exist');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.success).toBe(false);

    const badJsonRes = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.message).toBe('Invalid JSON payload');
  });
});
