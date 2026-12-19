const {
  Deployment,
  ENVIRONMENTS,
  DEPLOYMENT_STATUSES,
} = require('../models/Deployment');
const {
  Incident,
  SEVERITIES,
  INCIDENT_STATUSES,
} = require('../models/Incident');
const aiService = require('../services/aiService');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex } = require('../utils/regexHelpers');

const ALLOWED_TRIAGE_KEYS = ['suggestedSeverity', 'summary'];
const ALLOWED_SEARCH_KEYS = [
  'environment',
  'status',
  'severity',
  'service',
  'dateRange',
];
const ALLOWED_DATE_RANGE_KEYS = ['from', 'to'];
const ALLOWED_INSIGHTS_KEYS = ['summary'];
const ALL_STATUSES = [...DEPLOYMENT_STATUSES, ...INCIDENT_STATUSES];
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Checks whether a value is a plain JSON object (not null or an array).
const isPlainObject = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Rejects LLM objects that contain any keys outside the allowed whitelist.
const assertAllowedKeys = (obj, allowedKeys, errorMessage) => {
  const keys = Object.keys(obj);
  for (const key of keys) {
    if (!allowedKeys.includes(key)) {
      throw new AppError(errorMessage, 502);
    }
  }
};

// Validates a YYYY-MM-DD date string and rejects nonexistent calendar dates (e.g. 2026-02-31).
const parseIsoDateOnly = (value, fieldName) => {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) {
    throw new AppError(`AI returned an invalid ${fieldName} date.`, 502);
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new AppError(`AI returned an invalid ${fieldName} date.`, 502);
  }

  return value;
};

// Validates and whitelists the triage JSON returned by the AI service.
const validateTriageOutput = (raw) => {
  if (!isPlainObject(raw)) {
    throw new AppError('AI returned an invalid triage suggestion.', 502);
  }

  assertAllowedKeys(
    raw,
    ALLOWED_TRIAGE_KEYS,
    'AI returned unexpected fields in triage response.'
  );

  if (!SEVERITIES.includes(raw.suggestedSeverity)) {
    throw new AppError('AI returned an invalid severity suggestion.', 502);
  }

  if (typeof raw.summary !== 'string' || !raw.summary.trim()) {
    throw new AppError('AI returned an empty summary suggestion.', 502);
  }

  return {
    suggestedSeverity: raw.suggestedSeverity,
    summary: raw.summary.trim().slice(0, 120),
  };
};

// Validates and whitelists the structured filter JSON returned by the AI service.
const validateSearchFilters = (raw) => {
  if (!isPlainObject(raw)) {
    throw new AppError('AI returned invalid search filters.', 502);
  }

  assertAllowedKeys(
    raw,
    ALLOWED_SEARCH_KEYS,
    'AI returned disallowed search filter fields.'
  );

  let environment = null;
  if (raw.environment !== null && raw.environment !== undefined) {
    if (!ENVIRONMENTS.includes(raw.environment)) {
      throw new AppError('AI returned an invalid environment filter.', 502);
    }
    environment = raw.environment;
  }

  let status = null;
  if (raw.status !== null && raw.status !== undefined) {
    if (!ALL_STATUSES.includes(raw.status)) {
      throw new AppError('AI returned an invalid status filter.', 502);
    }
    status = raw.status;
  }

  let severity = null;
  if (raw.severity !== null && raw.severity !== undefined) {
    if (!SEVERITIES.includes(raw.severity)) {
      throw new AppError('AI returned an invalid severity filter.', 502);
    }
    severity = raw.severity;
  }

  let service = null;
  if (raw.service !== null && raw.service !== undefined) {
    if (typeof raw.service !== 'string') {
      throw new AppError('AI returned an invalid service filter.', 502);
    }
    const trimmed = raw.service.trim();
    if (trimmed.length > 80) {
      throw new AppError('AI returned an invalid service filter.', 502);
    }
    service = trimmed || null;
  }

  let from = null;
  let to = null;
  if (raw.dateRange !== null && raw.dateRange !== undefined) {
    if (!isPlainObject(raw.dateRange)) {
      throw new AppError('AI returned an invalid dateRange filter.', 502);
    }

    assertAllowedKeys(
      raw.dateRange,
      ALLOWED_DATE_RANGE_KEYS,
      'AI returned disallowed dateRange fields.'
    );

    from = parseIsoDateOnly(raw.dateRange.from, 'dateRange.from');
    to = parseIsoDateOnly(raw.dateRange.to, 'dateRange.to');

    if (from && to && from > to) {
      throw new AppError('AI returned a dateRange where from is after to.', 502);
    }
  }

  return {
    environment,
    status,
    severity,
    service,
    dateRange: { from, to },
  };
};

// Validates and whitelists the dashboard insights JSON returned by the AI service.
const validateInsightsOutput = (raw) => {
  if (!isPlainObject(raw)) {
    throw new AppError('AI returned an invalid insights summary.', 502);
  }

  assertAllowedKeys(
    raw,
    ALLOWED_INSIGHTS_KEYS,
    'AI returned unexpected fields in insights response.'
  );

  if (typeof raw.summary !== 'string' || !raw.summary.trim()) {
    throw new AppError('AI returned an empty insights summary.', 502);
  }

  return {
    summary: raw.summary.trim().slice(0, 1200),
  };
};

// Builds a safe MongoDB date range filter object from validated YYYY-MM-DD bounds.
const buildDateRangeQuery = (dateRange) => {
  const query = {};
  if (dateRange.from) {
    query.$gte = new Date(`${dateRange.from}T00:00:00.000Z`);
  }
  if (dateRange.to) {
    query.$lte = new Date(`${dateRange.to}T23:59:59.999Z`);
  }
  return Object.keys(query).length > 0 ? query : null;
};

// Computes numeric-only dashboard metrics for the authenticated user.
const computeNumericStats = async (ownerId) => {
  const [
    totalDeployments,
    successfulDeployments,
    openIncidentsCount,
    severityRows,
    resolutionStats,
  ] = await Promise.all([
    Deployment.countDocuments({ owner: ownerId }),
    Deployment.countDocuments({ owner: ownerId, status: 'success' }),
    Incident.countDocuments({
      owner: ownerId,
      status: { $in: ['open', 'investigating'] },
    }),
    Incident.aggregate([
      { $match: { owner: ownerId } },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),
    Incident.aggregate([
      {
        $match: {
          owner: ownerId,
          status: 'resolved',
          timeToResolveMs: { $ne: null },
        },
      },
      { $group: { _id: null, avgTimeToResolveMs: { $avg: '$timeToResolveMs' } } },
    ]),
  ]);

  const successRate =
    totalDeployments === 0
      ? 0
      : Math.round((successfulDeployments / totalDeployments) * 1000) / 10;

  const incidentsBySeverity = {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };

  for (const row of severityRows) {
    if (Object.prototype.hasOwnProperty.call(incidentsBySeverity, row._id)) {
      incidentsBySeverity[row._id] = row.count;
    }
  }

  const avgTimeToResolveMinutes =
    resolutionStats.length > 0
      ? Math.round((resolutionStats[0].avgTimeToResolveMs / 60000) * 10) / 10
      : null;

  return {
    totalDeployments,
    successRate,
    openIncidentsCount,
    incidentsBySeverity,
    avgTimeToResolveMinutes,
  };
};

// Suggests severity and a short title for an incident description without saving it.
const triage = asyncHandler(async (req, res) => {
  const rawResult = await aiService.triageIncident(req.body.description);
  const suggestion = validateTriageOutput(rawResult);

  res.status(200).json({
    success: true,
    data: suggestion,
  });
});

// Converts a natural-language query into validated filters and runs normal DB queries.
const search = asyncHandler(async (req, res) => {
  const todayIsoDate = new Date().toISOString().slice(0, 10);
  const rawFilters = await aiService.parseSearchFilters(req.body.query, todayIsoDate);
  const filters = validateSearchFilters(rawFilters);

  const includeDeployments =
    !filters.severity &&
    (!filters.status || DEPLOYMENT_STATUSES.includes(filters.status));
  const includeIncidents =
    !filters.environment &&
    (!filters.status || INCIDENT_STATUSES.includes(filters.status));

  const dateQuery = buildDateRangeQuery(filters.dateRange);

  let deployments = [];
  if (includeDeployments) {
    const depFilter = { owner: req.user._id };
    if (filters.environment) depFilter.environment = filters.environment;
    if (filters.status) depFilter.status = filters.status;
    if (filters.service) {
      depFilter.serviceName = { $regex: escapeRegex(filters.service), $options: 'i' };
    }
    if (dateQuery) depFilter.deployedAt = dateQuery;

    deployments = await Deployment.find(depFilter).sort({
      deployedAt: -1,
      createdAt: -1,
    });
  }

  let incidents = [];
  if (includeIncidents) {
    const incFilter = { owner: req.user._id };
    if (filters.severity) incFilter.severity = filters.severity;
    if (filters.status) incFilter.status = filters.status;
    if (filters.service) {
      incFilter.relatedService = { $regex: escapeRegex(filters.service), $options: 'i' };
    }
    if (dateQuery) incFilter.createdAt = dateQuery;

    incidents = await Incident.find(incFilter).sort({ createdAt: -1 });
  }

  res.status(200).json({
    success: true,
    data: {
      filters,
      deployments,
      incidents,
    },
  });
});

// Generates a 3-4 sentence AI summary using only aggregated numeric stats.
const insights = asyncHandler(async (req, res) => {
  const numericStats = await computeNumericStats(req.user._id);
  const rawResult = await aiService.generateDashboardInsights(numericStats);
  const validated = validateInsightsOutput(rawResult);

  res.status(200).json({
    success: true,
    data: validated,
  });
});

module.exports = {
  triage,
  search,
  insights,
  validateTriageOutput,
  validateSearchFilters,
  validateInsightsOutput,
};
