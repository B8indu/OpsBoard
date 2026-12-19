const request = require('supertest');
const app = require('../app');
const {
  connectTestDB,
  clearTestDB,
  closeTestDB,
  registerAndGetToken,
} = require('./setup');

// Creates a deployment payload with sensible defaults for test cases.
const makeDeploymentPayload = (overrides = {}) => ({
  serviceName: 'payments-api',
  version: '1.2.0',
  environment: 'production',
  status: 'success',
  deployedBy: 'Alice Dev',
  notes: 'Routine release',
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

describe('Deployments API (/api/deployments)', () => {
  test('blocks unauthorized access across all deployment endpoints', async () => {
    const fakeId = '507f1f77bcf86cd799439011';

    expect((await request(app).get('/api/deployments')).status).toBe(401);
    expect((await request(app).get(`/api/deployments/${fakeId}`)).status).toBe(401);
    expect((await request(app).post('/api/deployments').send(makeDeploymentPayload())).status).toBe(401);
    expect((await request(app).put(`/api/deployments/${fakeId}`).send({ status: 'failed' })).status).toBe(401);
    expect((await request(app).delete(`/api/deployments/${fakeId}`)).status).toBe(401);
  });

  test('creates, lists, reads, updates, and deletes a deployment', async () => {
    const { token, user } = await registerAndGetToken(app);

    // Create with omitted status/notes to verify defaults apply.
    const createRes = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        serviceName: 'auth-service',
        version: '2.0.1',
        environment: 'staging',
        deployedBy: 'Alice Dev',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    const created = createRes.body.data;
    expect(created.status).toBe('success');
    expect(created.notes).toBe('');
    expect(created.owner).toBe(user._id);

    // List
    const listRes = await request(app)
      .get('/api/deployments')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    // Get by ID
    const getRes = await request(app)
      .get(`/api/deployments/${created._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.serviceName).toBe('auth-service');

    // Update
    const updateRes = await request(app)
      .put(`/api/deployments/${created._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        status: 'rolled-back',
        notes: 'Latency spike after rollout',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.status).toBe('rolled-back');
    expect(updateRes.body.data.notes).toBe('Latency spike after rollout');
    expect(updateRes.body.data.serviceName).toBe('auth-service');

    // Delete
    const deleteRes = await request(app)
      .delete(`/api/deployments/${created._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);

    // Confirm deleted
    const afterDeleteRes = await request(app)
      .get(`/api/deployments/${created._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(afterDeleteRes.status).toBe(404);
  });

  test('isolates deployment records between different users', async () => {
    const alice = await registerAndGetToken(app, { email: 'alice@example.com' });
    const bob = await registerAndGetToken(app, { name: 'Bob Dev', email: 'bob@example.com' });

    const createRes = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${alice.token}`)
      .send(makeDeploymentPayload());

    const deploymentId = createRes.body.data._id;

    const bobListRes = await request(app)
      .get('/api/deployments')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobListRes.status).toBe(200);
    expect(bobListRes.body.data).toHaveLength(0);

    expect(
      (await request(app).get(`/api/deployments/${deploymentId}`).set('Authorization', `Bearer ${bob.token}`)).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .put(`/api/deployments/${deploymentId}`)
          .set('Authorization', `Bearer ${bob.token}`)
          .send({ status: 'failed' })
      ).status
    ).toBe(404);
    expect(
      (await request(app).delete(`/api/deployments/${deploymentId}`).set('Authorization', `Bearer ${bob.token}`)).status
    ).toBe(404);
  });

  test('filters deployments by environment, status, and safe partial service search', async () => {
    const { token } = await registerAndGetToken(app);

    await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${token}`)
      .send(
        makeDeploymentPayload({
          serviceName: 'payments+api.v2',
          environment: 'production',
          status: 'success',
        })
      );

    await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${token}`)
      .send(
        makeDeploymentPayload({
          serviceName: 'billing-worker',
          environment: 'staging',
          status: 'failed',
        })
      );

    const envRes = await request(app)
      .get('/api/deployments?environment=staging')
      .set('Authorization', `Bearer ${token}`);
    expect(envRes.status).toBe(200);
    expect(envRes.body.data).toHaveLength(1);
    expect(envRes.body.data[0].serviceName).toBe('billing-worker');

    const statusRes = await request(app)
      .get('/api/deployments?status=failed')
      .set('Authorization', `Bearer ${token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data).toHaveLength(1);

    const serviceRes = await request(app)
      .get('/api/deployments?service=PAYMENTS%2BAPI.V2')
      .set('Authorization', `Bearer ${token}`);
    expect(serviceRes.status).toBe(200);
    expect(serviceRes.body.data).toHaveLength(1);
    expect(serviceRes.body.data[0].serviceName).toBe('payments+api.v2');
  });

  test('returns 400 on validation failures and invalid IDs', async () => {
    const { token } = await registerAndGetToken(app);

    const invalidCreateRes = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        serviceName: 123,
        version: '',
        environment: 'prod',
        status: 'unknown',
        deployedBy: '   ',
        deployedAt: 'not-a-date',
      });

    expect(invalidCreateRes.status).toBe(400);
    expect(invalidCreateRes.body.success).toBe(false);
    const fields = invalidCreateRes.body.errors.map((err) => err.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        'serviceName',
        'version',
        'environment',
        'status',
        'deployedBy',
        'deployedAt',
      ])
    );

    const badFilterRes = await request(app)
      .get('/api/deployments?environment=invalid')
      .set('Authorization', `Bearer ${token}`);
    expect(badFilterRes.status).toBe(400);

    const badIdRes = await request(app)
      .get('/api/deployments/not-a-valid-id')
      .set('Authorization', `Bearer ${token}`);
    expect(badIdRes.status).toBe(400);

    const created = await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${token}`)
      .send(makeDeploymentPayload());

    const badUpdateRes = await request(app)
      .put(`/api/deployments/${created.body.data._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ serviceName: '   ' });
    expect(badUpdateRes.status).toBe(400);
  });
});
