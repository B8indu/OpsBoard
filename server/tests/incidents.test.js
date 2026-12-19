const request = require('supertest');
const app = require('../app');
const {
  connectTestDB,
  clearTestDB,
  closeTestDB,
  registerAndGetToken,
} = require('./setup');

// Creates an incident payload with sensible defaults for test cases.
const makeIncidentPayload = (overrides = {}) => ({
  title: 'Checkout 500 errors',
  description: 'Users seeing HTTP 500 on payment step',
  severity: 'high',
  status: 'open',
  relatedService: 'payments-api',
  ...overrides,
});

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

describe('Incidents API (/api/incidents)', () => {
  test('blocks unauthorized access across all incident endpoints', async () => {
    const fakeId = '507f1f77bcf86cd799439011';

    expect((await request(app).get('/api/incidents')).status).toBe(401);
    expect((await request(app).get(`/api/incidents/${fakeId}`)).status).toBe(401);
    expect((await request(app).post('/api/incidents').send(makeIncidentPayload())).status).toBe(401);
    expect((await request(app).put(`/api/incidents/${fakeId}`).send({ status: 'resolved' })).status).toBe(401);
    expect((await request(app).delete(`/api/incidents/${fakeId}`)).status).toBe(401);
  });

  test('creates, lists, reads, updates, and deletes an incident', async () => {
    const { token, user } = await registerAndGetToken(app);

    const createRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'API latency spike',
        severity: 'medium',
        relatedService: 'orders-api',
      });

    expect(createRes.status).toBe(201);
    const created = createRes.body.data;
    expect(created.status).toBe('open');
    expect(created.description).toBe('');
    expect(created.resolvedAt).toBeNull();
    expect(created.timeToResolveMs).toBeNull();
    expect(created.owner).toBe(user._id);

    const listRes = await request(app)
      .get('/api/incidents')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    const getRes = await request(app)
      .get(`/api/incidents/${created._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.title).toBe('API latency spike');

    const deleteRes = await request(app)
      .delete(`/api/incidents/${created._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(deleteRes.status).toBe(200);

    const afterDeleteRes = await request(app)
      .get(`/api/incidents/${created._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(afterDeleteRes.status).toBe(404);
  });

  test('auto-calculates, preserves, and clears time-to-resolve across status changes', async () => {
    const { token } = await registerAndGetToken(app);
    const createdAt = '2026-01-10T10:00:00.000Z';
    const resolvedAt = '2026-01-10T11:30:00.000Z';
    const ninetyMinutesMs = 90 * 60 * 1000;

    // Create incident directly in resolved state.
    const directResolvedRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send(
        makeIncidentPayload({
          status: 'resolved',
          createdAt,
          resolvedAt,
        })
      );

    expect(directResolvedRes.status).toBe(201);
    expect(directResolvedRes.body.data.timeToResolveMs).toBe(ninetyMinutesMs);

    const incidentId = directResolvedRes.body.data._id;

    // Unrelated update while still resolved should preserve resolvedAt and duration.
    const editTitleRes = await request(app)
      .put(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated checkout outage' });

    expect(editTitleRes.status).toBe(200);
    expect(editTitleRes.body.data.resolvedAt).toBe(resolvedAt);
    expect(editTitleRes.body.data.timeToResolveMs).toBe(ninetyMinutesMs);

    // Reopening should clear both resolution fields.
    const reopenRes = await request(app)
      .put(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'investigating' });

    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.resolvedAt).toBeNull();
    expect(reopenRes.body.data.timeToResolveMs).toBeNull();

    // Resolving without explicit resolvedAt should auto-populate both fields.
    const autoResolveRes = await request(app)
      .put(`/api/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'resolved' });

    expect(autoResolveRes.status).toBe(200);
    expect(autoResolveRes.body.data.resolvedAt).toBeTruthy();
    expect(autoResolveRes.body.data.timeToResolveMs).toBeGreaterThanOrEqual(0);
  });

  test('rejects resolvedAt earlier than createdAt with 400', async () => {
    const { token } = await registerAndGetToken(app);

    const res = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send(
        makeIncidentPayload({
          status: 'resolved',
          createdAt: '2026-01-10T12:00:00.000Z',
          resolvedAt: '2026-01-10T11:00:00.000Z',
        })
      );

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/earlier than createdAt/i);
  });

  test('isolates incident records between different users', async () => {
    const alice = await registerAndGetToken(app, { email: 'alice@example.com' });
    const bob = await registerAndGetToken(app, { name: 'Bob Dev', email: 'bob@example.com' });

    const createRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${alice.token}`)
      .send(makeIncidentPayload());

    const incidentId = createRes.body.data._id;

    const bobListRes = await request(app)
      .get('/api/incidents')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobListRes.body.data).toHaveLength(0);

    expect(
      (await request(app).get(`/api/incidents/${incidentId}`).set('Authorization', `Bearer ${bob.token}`)).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .put(`/api/incidents/${incidentId}`)
          .set('Authorization', `Bearer ${bob.token}`)
          .send({ status: 'resolved' })
      ).status
    ).toBe(404);
    expect(
      (await request(app).delete(`/api/incidents/${incidentId}`).set('Authorization', `Bearer ${bob.token}`)).status
    ).toBe(404);
  });

  test('filters incidents by status, severity, and related service', async () => {
    const { token } = await registerAndGetToken(app);

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send(
        makeIncidentPayload({
          severity: 'critical',
          status: 'open',
          relatedService: 'auth-service',
        })
      );

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send(
        makeIncidentPayload({
          severity: 'low',
          status: 'resolved',
          relatedService: 'search-api',
        })
      );

    const statusRes = await request(app)
      .get('/api/incidents?status=open')
      .set('Authorization', `Bearer ${token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data).toHaveLength(1);
    expect(statusRes.body.data[0].relatedService).toBe('auth-service');

    const severityRes = await request(app)
      .get('/api/incidents?severity=low')
      .set('Authorization', `Bearer ${token}`);
    expect(severityRes.status).toBe(200);
    expect(severityRes.body.data).toHaveLength(1);
    expect(severityRes.body.data[0].relatedService).toBe('search-api');

    const serviceRes = await request(app)
      .get('/api/incidents?service=AUTH')
      .set('Authorization', `Bearer ${token}`);
    expect(serviceRes.status).toBe(200);
    expect(serviceRes.body.data).toHaveLength(1);
  });

  test('returns 400 on validation failures and invalid IDs', async () => {
    const { token } = await registerAndGetToken(app);

    const invalidCreateRes = await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: '   ',
        severity: 'extreme',
        status: 'closed',
        relatedService: '',
        createdAt: 'bad-date',
      });

    expect(invalidCreateRes.status).toBe(400);
    const fields = invalidCreateRes.body.errors.map((err) => err.field);
    expect(fields).toEqual(
      expect.arrayContaining(['title', 'severity', 'status', 'relatedService', 'createdAt'])
    );

    const badFilterRes = await request(app)
      .get('/api/incidents?severity=urgent')
      .set('Authorization', `Bearer ${token}`);
    expect(badFilterRes.status).toBe(400);

    const badIdRes = await request(app)
      .get('/api/incidents/not-a-valid-id')
      .set('Authorization', `Bearer ${token}`);
    expect(badIdRes.status).toBe(400);
  });
});

describe('Dashboard API (/api/dashboard)', () => {
  test('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(401);
  });

  test('returns zeroed metrics and null avgTimeToResolveMs when empty', async () => {
    const { token } = await registerAndGetToken(app);

    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      totalDeployments: 0,
      successRate: 0,
      openIncidentsCount: 0,
      incidentsBySeverity: {
        low: 0,
        medium: 0,
        high: 0,
        critical: 0,
      },
      avgTimeToResolveMs: null,
    });
  });

  test('aggregates stats scoped strictly to the logged-in user', async () => {
    const alice = await registerAndGetToken(app, { email: 'alice@example.com' });
    const bob = await registerAndGetToken(app, { name: 'Bob Dev', email: 'bob@example.com' });

    // Alice: 3 deployments (2 success, 1 failed -> 66.7%)
    for (const status of ['success', 'success', 'failed']) {
      await request(app)
        .post('/api/deployments')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({
          serviceName: 'api',
          version: '1.0.0',
          environment: 'production',
          status,
          deployedBy: 'Alice Dev',
        });
    }

    // Alice: 1 open (high), 1 investigating (critical), 2 resolved (low: 30m, medium: 90m -> avg 60m)
    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${alice.token}`)
      .send(makeIncidentPayload({ severity: 'high', status: 'open' }));

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${alice.token}`)
      .send(makeIncidentPayload({ severity: 'critical', status: 'investigating' }));

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${alice.token}`)
      .send(
        makeIncidentPayload({
          severity: 'low',
          status: 'resolved',
          createdAt: '2026-01-10T10:00:00.000Z',
          resolvedAt: '2026-01-10T10:30:00.000Z',
        })
      );

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${alice.token}`)
      .send(
        makeIncidentPayload({
          severity: 'medium',
          status: 'resolved',
          createdAt: '2026-01-10T10:00:00.000Z',
          resolvedAt: '2026-01-10T11:30:00.000Z',
        })
      );

    // Bob's data must not affect Alice's dashboard.
    await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({
        serviceName: 'bob-svc',
        version: '1.0.0',
        environment: 'dev',
        status: 'failed',
        deployedBy: 'Bob Dev',
      });

    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${alice.token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      totalDeployments: 3,
      successRate: 66.7,
      openIncidentsCount: 2,
      incidentsBySeverity: {
        low: 1,
        medium: 1,
        high: 1,
        critical: 1,
      },
      avgTimeToResolveMs: 60 * 60 * 1000,
    });
  });
});
