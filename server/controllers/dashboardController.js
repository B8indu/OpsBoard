const { Deployment } = require('../models/Deployment');
const { Incident } = require('../models/Incident');
const asyncHandler = require('../utils/asyncHandler');

// Aggregates deployment and incident summary metrics for the logged-in user's dashboard.
const getDashboardStats = asyncHandler(async (req, res) => {
  const ownerId = req.user._id;

  const [
    totalDeployments,
    successfulDeployments,
    openIncidentsCount,
    severityRows,
    resolutionStats,
  ] = await Promise.all([
    Deployment.countDocuments({ owner: ownerId }),
    Deployment.countDocuments({ owner: ownerId, status: 'success' }),
    // Counts both open and investigating incidents because neither is resolved yet.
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

  // Always return every severity key so the UI never has to guard against missing keys.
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

  const avgTimeToResolveMs =
    resolutionStats.length > 0
      ? Math.round(resolutionStats[0].avgTimeToResolveMs)
      : null;

  res.status(200).json({
    success: true,
    data: {
      totalDeployments,
      successRate,
      openIncidentsCount,
      incidentsBySeverity,
      avgTimeToResolveMs,
    },
  });
});

module.exports = {
  getDashboardStats,
};
