const { Incident } = require('../models/Incident');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { calculateResolutionFields } = require('../utils/incidentHelpers');
const { escapeRegex } = require('../utils/regexHelpers');

// Lists all incidents belonging to the logged-in user with optional filters.
const getIncidents = asyncHandler(async (req, res) => {
  const { status, severity, service } = req.query;
  const filter = { owner: req.user._id };

  if (status) {
    filter.status = status;
  }

  if (severity) {
    filter.severity = severity;
  }

  if (service) {
    filter.relatedService = { $regex: escapeRegex(service.trim()), $options: 'i' };
  }

  const incidents = await Incident.find(filter).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: incidents,
  });
});

// Fetches a single incident owned by the logged-in user.
const getIncidentById = asyncHandler(async (req, res) => {
  const incident = await Incident.findOne({
    _id: req.params.id,
    owner: req.user._id,
  });

  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  res.status(200).json({
    success: true,
    data: incident,
  });
});

// Creates a new incident and calculates time-to-resolve if it starts as resolved.
const createIncident = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    severity,
    status,
    relatedService,
    createdAt,
    resolvedAt,
  } = req.body;

  const finalStatus = status || 'open';
  const finalCreatedAt = createdAt ? new Date(createdAt) : new Date();

  const resolution = calculateResolutionFields({
    status: finalStatus,
    createdAt: finalCreatedAt,
    resolvedAt,
  });

  const incident = await Incident.create({
    title,
    description: description !== undefined ? description : '',
    severity,
    status: finalStatus,
    relatedService,
    createdAt: finalCreatedAt,
    resolvedAt: resolution.resolvedAt,
    timeToResolveMs: resolution.timeToResolveMs,
    owner: req.user._id,
  });

  res.status(201).json({
    success: true,
    data: incident,
  });
});

// Updates an incident and recalculates or clears resolution fields based on its status.
const updateIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.findOne({
    _id: req.params.id,
    owner: req.user._id,
  });

  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  const {
    title,
    description,
    severity,
    status,
    relatedService,
    createdAt,
    resolvedAt,
  } = req.body;

  if (title !== undefined) incident.title = title;
  if (description !== undefined) incident.description = description;
  if (severity !== undefined) incident.severity = severity;
  if (status !== undefined) incident.status = status;
  if (relatedService !== undefined) incident.relatedService = relatedService;
  if (createdAt !== undefined) incident.createdAt = new Date(createdAt);

  const resolution = calculateResolutionFields({
    status: incident.status,
    createdAt: incident.createdAt,
    resolvedAt,
    existingResolvedAt: incident.resolvedAt,
  });

  incident.resolvedAt = resolution.resolvedAt;
  incident.timeToResolveMs = resolution.timeToResolveMs;

  await incident.save();

  res.status(200).json({
    success: true,
    data: incident,
  });
});

// Deletes an incident owned by the logged-in user.
const deleteIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.findOneAndDelete({
    _id: req.params.id,
    owner: req.user._id,
  });

  if (!incident) {
    throw new AppError('Incident not found', 404);
  }

  res.status(200).json({
    success: true,
    data: { id: incident._id },
    message: 'Incident deleted',
  });
});

module.exports = {
  getIncidents,
  getIncidentById,
  createIncident,
  updateIncident,
  deleteIncident,
};
