const mongoose = require('mongoose');

const ENVIRONMENTS = ['dev', 'staging', 'production'];
const DEPLOYMENT_STATUSES = ['success', 'failed', 'rolled-back'];

const deploymentSchema = new mongoose.Schema(
  {
    serviceName: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      maxlength: [80, 'Service name cannot exceed 80 characters'],
    },
    version: {
      type: String,
      required: [true, 'Version is required'],
      trim: true,
      maxlength: [40, 'Version cannot exceed 40 characters'],
    },
    environment: {
      type: String,
      required: [true, 'Environment is required'],
      enum: {
        values: ENVIRONMENTS,
        message: `Environment must be one of: ${ENVIRONMENTS.join(', ')}`,
      },
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      enum: {
        values: DEPLOYMENT_STATUSES,
        message: `Status must be one of: ${DEPLOYMENT_STATUSES.join(', ')}`,
      },
      default: 'success',
    },
    deployedBy: {
      type: String,
      required: [true, 'Deployed by is required'],
      trim: true,
      maxlength: [80, 'Deployed by cannot exceed 80 characters'],
    },
    deployedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Speeds up newest-first deployment queries scoped to a single user.
deploymentSchema.index({ owner: 1, deployedAt: -1 });

const Deployment = mongoose.model('Deployment', deploymentSchema);

module.exports = {
  Deployment,
  ENVIRONMENTS,
  DEPLOYMENT_STATUSES,
};
