const request = require('supertest');
const aiService = require('../services/aiService');
const AppError = require('../utils/AppError');
const { Incident } = require('../models/Incident');
const {
  connectTestDB,
  clearTestDB,
  closeTestDB,
  registerAndGetToken,
} = require('./setup');

// Mock Gemini calls so tests never hit the real API.
jest.mock('../services/aiService');

const app = require('../app');
const actualAiService = jest.requireActual('../services/aiService');

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  jest.clearAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

describe('AI API (/api/ai)', () => {
  test('blocks unauthorized access across all AI endpoints', async () => {
    expect((await request(app).post('/api/ai/triage').send({ description: 'Outage' })).status).toBe(401);
    expect((await request(app).post('/api/ai/search').send({ query: 'failed prod' })).status).toBe(401);
    expect((await request(app).post('/api/ai/insights')).status).toBe(401);

    expect(aiService.triageIncident).not.toHaveBeenCalled();
    expect(aiService.parseSearchFilters).not.toHaveBeenCalled();
    expect(aiService.generateDashboardInsights).not.toHaveBeenCalled();
  });

  test('validates input presence and length caps on triage and search', async () => {
    const { token } = await registerAndGetToken(app);

    const emptyTriage = await request(app)
      .post('/api/ai/triage')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: '   ' });
    expect(emptyTriage.status).toBe(400);

    const longTriage = await request(app)
      .post('/api/ai/triage')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: 'x'.repeat(2001) });
    expect(longTriage.status).toBe(400);

    const emptySearch = await request(app)
      .post('/api/ai/search')
      .set('Authorization', `Bearer ${token}`)
      .send({ query: '' });
    expect(emptySearch.status).toBe(400);

    const longSearch = await request(app)
      .post('/api/ai/search')
      .set('Authorization', `Bearer ${token}`)
      .send({ query: 'q'.repeat(301) });
    expect(longSearch.status).toBe(400);

    expect(aiService.triageIncident).not.toHaveBeenCalled();
    expect(aiService.parseSearchFilters).not.toHaveBeenCalled();
  });

  test('POST /api/ai/triage returns a validated suggestion without saving anything', async () => {
    const { token } = await registerAndGetToken(app);
    aiService.triageIncident.mockResolvedValue({
      suggestedSeverity: 'critical',
      summary: '  Checkout API returning 500s for all users  ',
    });

    const res = await request(app)
      .post('/api/ai/triage')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: 'All checkout requests are failing with HTTP 500.' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        suggestedSeverity: 'critical',
        summary: 'Checkout API returning 500s for all users',
      },
    });
    expect(aiService.triageIncident).toHaveBeenCalledWith(
      'All checkout requests are failing with HTTP 500.'
    );
    expect(await Incident.countDocuments()).toBe(0);
  });

  test('POST /api/ai/triage rejects invalid LLM output with 502', async () => {
    const { token } = await registerAndGetToken(app);

    aiService.triageIncident.mockResolvedValue({
      suggestedSeverity: 'urgent',
      summary: 'Bad severity value',
    });
    const badEnumRes = await request(app)
      .post('/api/ai/triage')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: 'Slow queries' });
    expect(badEnumRes.status).toBe(502);

    aiService.triageIncident.mockResolvedValue({
      suggestedSeverity: 'high',
      summary: 'Valid summary',
      extraField: 'should-not-be-here',
    });
    const extraKeyRes = await request(app)
      .post('/api/ai/triage')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: 'Slow queries' });
    expect(extraKeyRes.status).toBe(502);
  });

  test('POST /api/ai/triage surfaces timeout (504) and rate limit (429) errors cleanly', async () => {
    const { token } = await registerAndGetToken(app);

    aiService.triageIncident.mockRejectedValueOnce(
      new AppError('AI request timed out. Please try again.', 504)
    );
    const timeoutRes = await request(app)
      .post('/api/ai/triage')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: 'Database timeout' });
    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.body.success).toBe(false);

    aiService.triageIncident.mockRejectedValueOnce(
      new AppError('AI rate limit reached. Please try again shortly.', 429)
    );
    const rateRes = await request(app)
      .post('/api/ai/triage')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: 'Database timeout' });
    expect(rateRes.status).toBe(429);
    expect(rateRes.body.success).toBe(false);
  });

  test('POST /api/ai/search runs safe owner-scoped queries from validated filters', async () => {
    const alice = await registerAndGetToken(app, { email: 'alice@example.com' });
    const bob = await registerAndGetToken(app, { name: 'Bob Dev', email: 'bob@example.com' });

    await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        serviceName: 'payments+api',
        version: '2.0.0',
        environment: 'production',
        status: 'failed',
        deployedBy: 'Alice Dev',
        deployedAt: '2026-12-10T12:00:00.000Z',
      });

    await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        serviceName: 'auth-service',
        version: '1.0.0',
        environment: 'staging',
        status: 'success',
        deployedBy: 'Alice Dev',
        deployedAt: '2026-12-01T12:00:00.000Z',
      });

    // Bob's matching record must never leak into Alice's AI search results.
    await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({
        serviceName: 'payments+api',
        version: '3.0.0',
        environment: 'production',
        status: 'failed',
        deployedBy: 'Bob Dev',
        deployedAt: '2026-12-10T12:00:00.000Z',
      });

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        title: 'Payments outage',
        severity: 'critical',
        status: 'open',
        relatedService: 'payments+api',
        createdAt: '2026-12-10T12:30:00.000Z',
      });

    // Filter targeting deployments only (environment set, severity null).
    aiService.parseSearchFilters.mockResolvedValueOnce({
      environment: 'production',
      status: 'failed',
      severity: null,
      service: 'payments+api',
      dateRange: { from: '2026-12-09', to: '2026-12-11' },
    });

    const depSearchRes = await request(app)
      .post('/api/ai/search')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ query: 'failed payments+api production deploys around Dec 10' });

    expect(depSearchRes.status).toBe(200);
    expect(depSearchRes.body.data.deployments).toHaveLength(1);
    expect(depSearchRes.body.data.deployments[0].version).toBe('2.0.0');
    expect(depSearchRes.body.data.incidents).toHaveLength(0);

    // Filter matching both collections (only service + dateRange set).
    aiService.parseSearchFilters.mockResolvedValueOnce({
      environment: null,
      status: null,
      severity: null,
      service: 'payments+api',
      dateRange: { from: '2026-12-09', to: '2026-12-11' },
    });

    const bothRes = await request(app)
      .post('/api/ai/search')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ query: 'everything for payments+api Dec 9 to 11' });

    expect(bothRes.status).toBe(200);
    expect(bothRes.body.data.deployments).toHaveLength(1);
    expect(bothRes.body.data.incidents).toHaveLength(1);
  });

  test('POST /api/ai/search rejects disallowed keys, invalid enums, and bad dates with 502', async () => {
    const { token } = await registerAndGetToken(app);

    // Attempted raw Mongo operator must be rejected.
    aiService.parseSearchFilters.mockResolvedValueOnce({
      environment: null,
      status: null,
      severity: null,
      service: null,
      dateRange: null,
      $where: 'this.owner != null',
    });
    expect(
      (
        await request(app)
          .post('/api/ai/search')
          .set('Authorization', `Bearer ${token}`)
          .send({ query: 'all deploys' })
      ).status
    ).toBe(502);

    // Invalid calendar date (Feb 31) must be rejected.
    aiService.parseSearchFilters.mockResolvedValueOnce({
      environment: null,
      status: null,
      severity: null,
      service: null,
      dateRange: { from: '2026-02-31', to: null },
    });
    expect(
      (
        await request(app)
          .post('/api/ai/search')
          .set('Authorization', `Bearer ${token}`)
          .send({ query: 'feb deploys' })
      ).status
    ).toBe(502);

    // Reversed date range (from > to) must be rejected.
    aiService.parseSearchFilters.mockResolvedValueOnce({
      environment: null,
      status: null,
      severity: null,
      service: null,
      dateRange: { from: '2026-12-15', to: '2026-12-10' },
    });
    expect(
      (
        await request(app)
          .post('/api/ai/search')
          .set('Authorization', `Bearer ${token}`)
          .send({ query: 'reversed dates' })
      ).status
    ).toBe(502);
  });

  test('POST /api/ai/insights sends only aggregated numbers and returns summary', async () => {
    const { token } = await registerAndGetToken(app);

    await request(app)
      .post('/api/deployments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        serviceName: 'secret-internal-service',
        version: '1.0.0',
        environment: 'production',
        status: 'success',
        deployedBy: 'Alice Dev',
        notes: 'Sensitive deployment note',
      });

    await request(app)
      .post('/api/incidents')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Confidential outage title',
        description: 'Detailed internal description',
        severity: 'high',
        status: 'resolved',
        relatedService: 'secret-internal-service',
        createdAt: '2026-12-10T10:00:00.000Z',
        resolvedAt: '2026-12-10T10:30:00.000Z',
      });

    aiService.generateDashboardInsights.mockResolvedValue({
      summary: 'Deployment reliability is at 100%. One high-severity incident was resolved in 30 minutes. No incidents are currently open.',
    });

    const res = await request(app)
      .post('/api/ai/insights')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.summary).toMatch(/100%/);

    // Confirm no titles, descriptions, notes, or service names were sent to Gemini.
    expect(aiService.generateDashboardInsights).toHaveBeenCalledWith({
      totalDeployments: 1,
      successRate: 100,
      openIncidentsCount: 0,
      incidentsBySeverity: { low: 0, medium: 0, high: 1, critical: 0 },
      avgTimeToResolveMinutes: 30,
    });
  });

  test('POST /api/ai/insights rejects invalid LLM output with 502', async () => {
    const { token } = await registerAndGetToken(app);
    aiService.generateDashboardInsights.mockResolvedValue({ summary: '   ' });

    const res = await request(app)
      .post('/api/ai/insights')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(502);
  });

  test('enforces per-user rate limit of 15 AI requests per minute', async () => {
    const { token } = await registerAndGetToken(app);
    aiService.triageIncident.mockResolvedValue({
      suggestedSeverity: 'low',
      summary: 'Minor issue',
    });

    for (let i = 0; i < 15; i += 1) {
      const okRes = await request(app)
        .post('/api/ai/triage')
        .set('Authorization', `Bearer ${token}`)
        .send({ description: 'Minor latency' });
      expect(okRes.status).toBe(200);
    }

    const blockedRes = await request(app)
      .post('/api/ai/triage')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: 'Minor latency' });
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.success).toBe(false);
  });
});

describe('aiService helpers (unit)', () => {
  test('parseJsonResponse parses valid JSON and throws 502 on bad/empty JSON', () => {
    expect(actualAiService.parseJsonResponse('{"summary":"ok"}')).toEqual({
      summary: 'ok',
    });
    expect(() => actualAiService.parseJsonResponse('')).toThrow(AppError);
    expect(() => actualAiService.parseJsonResponse('{not valid json')).toThrow(AppError);

    try {
      actualAiService.parseJsonResponse('not json');
    } catch (err) {
      expect(err.statusCode).toBe(502);
    }
  });

  test('handleGeminiError maps timeout, rate limit, and generic errors cleanly', () => {
    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    expect(actualAiService.handleGeminiError(abortErr).statusCode).toBe(504);

    const rateErr = Object.assign(new Error('Quota exceeded'), { status: 429 });
    expect(actualAiService.handleGeminiError(rateErr).statusCode).toBe(429);

    const otherErr = new Error('Unexpected upstream crash');
    expect(actualAiService.handleGeminiError(otherErr).statusCode).toBe(502);
  });
});
