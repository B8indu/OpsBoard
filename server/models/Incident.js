const mongoose = require('mongoose');

const SEVERITIES = ['low', 'medium', 'high', 'critical'];
const INCIDENT_STATUSES = ['open', 'investigating', 'resolved'];

const incidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    severity: {
      type: String,
      required: [true, 'Severity is required'],
      enum: {
        values: SEVERITIES,
        message: `Severity must be one of: ${SEVERITIES.join(', ')}`,
      },
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      enum: {
        values: INCIDENT_STATUSES,
        message: `Status must be one of: ${INCIDENT_STATUSES.join(', ')}`,
      },
      default: 'open',
    },
    relatedService: {
      type: String,
      required: [true, 'Related service is required'],
      trim: true,
      maxlength: [80, 'Related service cannot exceed 80 characters'],
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    // Duration in milliseconds between createdAt and resolvedAt (null while unresolved).
    timeToResolveMs: {
      type: Number,
      default: null,
      min: [0, 'Time to resolve cannot be negative'],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    // Manage updatedAt automatically while keeping createdAt explicitly editable on create/backfill.
    timestamps: { createdAt: false, updatedAt: true },
  }
);

// Speeds up newest-first incident queries scoped to a single user.
incidentSchema.index({ owner: 1, createdAt: -1 });

const Incident = mongoose.model('Incident', incidentSchema);

module.exports = {
  Incident,
  SEVERITIES,
  INCIDENT_STATUSES,
};
