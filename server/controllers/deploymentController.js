const { Deployment } = require('../models/Deployment');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex } = require('../utils/regexHelpers');

// Lists all deployments belonging to the logged-in user with optional filters.
const getDeployments = asyncHandler(async (req, res) => {
  const { environment, status, service } = req.query;
  const filter = { owner: req.user._id };

  if (environment) {
    filter.environment = environment;
  }

  if (status) {
    filter.status = status;
  }

  if (service) {
    filter.serviceName = { $regex: escapeRegex(service.trim()), $options: 'i' };
  }

  const deployments = await Deployment.find(filter).sort({
    deployedAt: -1,
    createdAt: -1,
  });

  res.status(200).json({
    success: true,
    data: deployments,
  });
});

// Fetches a single deployment owned by the logged-in user.
const getDeploymentById = asyncHandler(async (req, res) => {
  const deployment = await Deployment.findOne({
    _id: req.params.id,
    owner: req.user._id,
  });

  if (!deployment) {
    throw new AppError('Deployment not found', 404);
  }

  res.status(200).json({
    success: true,
    data: deployment,
  });
});

// Creates a new deployment record scoped to the logged-in user.
const createDeployment = asyncHandler(async (req, res) => {
  const {
    serviceName,
    version,
    environment,
    status,
    deployedBy,
    deployedAt,
    notes,
  } = req.body;

  const deploymentData = {
    serviceName,
    version,
    environment,
    deployedBy,
    owner: req.user._id,
  };

  if (status !== undefined) {
    deploymentData.status = status;
  }

  if (deployedAt !== undefined) {
    deploymentData.deployedAt = new Date(deployedAt);
  }

  if (notes !== undefined) {
    deploymentData.notes = notes;
  }

  const deployment = await Deployment.create(deploymentData);

  res.status(201).json({
    success: true,
    data: deployment,
  });
});

// Updates allowed fields on a deployment owned by the logged-in user.
const updateDeployment = asyncHandler(async (req, res) => {
  const deployment = await Deployment.findOne({
    _id: req.params.id,
    owner: req.user._id,
  });

  if (!deployment) {
    throw new AppError('Deployment not found', 404);
  }

  const {
    serviceName,
    version,
    environment,
    status,
    deployedBy,
    deployedAt,
    notes,
  } = req.body;

  if (serviceName !== undefined) deployment.serviceName = serviceName;
  if (version !== undefined) deployment.version = version;
  if (environment !== undefined) deployment.environment = environment;
  if (status !== undefined) deployment.status = status;
  if (deployedBy !== undefined) deployment.deployedBy = deployedBy;
  if (deployedAt !== undefined) deployment.deployedAt = new Date(deployedAt);
  if (notes !== undefined) deployment.notes = notes;

  await deployment.save();

  res.status(200).json({
    success: true,
    data: deployment,
  });
});

// Deletes a deployment owned by the logged-in user.
const deleteDeployment = asyncHandler(async (req, res) => {
  const deployment = await Deployment.findOneAndDelete({
    _id: req.params.id,
    owner: req.user._id,
  });

  if (!deployment) {
    throw new AppError('Deployment not found', 404);
  }

  res.status(200).json({
    success: true,
    data: { id: deployment._id },
    message: 'Deployment deleted',
  });
});

module.exports = {
  getDeployments,
  getDeploymentById,
  createDeployment,
  updateDeployment,
  deleteDeployment,
};
