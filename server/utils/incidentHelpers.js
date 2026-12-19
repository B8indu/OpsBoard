const AppError = require('./AppError');

// Computes resolvedAt and timeToResolveMs based on an incident's status and timestamps.
const calculateResolutionFields = ({
  status,
  createdAt,
  resolvedAt,
  existingResolvedAt = null,
}) => {
  // Unresolved incidents should never keep stale resolution timestamps or durations.
  if (status !== 'resolved') {
    return {
      resolvedAt: null,
      timeToResolveMs: null,
    };
  }

  const createdDate = new Date(createdAt);
  if (Number.isNaN(createdDate.getTime())) {
    throw new AppError('Invalid createdAt date', 400);
  }

  let resolvedDate;
  if (resolvedAt !== undefined && resolvedAt !== null && resolvedAt !== '') {
    resolvedDate = new Date(resolvedAt);
  } else if (existingResolvedAt) {
    resolvedDate = new Date(existingResolvedAt);
  } else {
    resolvedDate = new Date();
  }

  if (Number.isNaN(resolvedDate.getTime())) {
    throw new AppError('Invalid resolvedAt date', 400);
  }

  const diffMs = resolvedDate.getTime() - createdDate.getTime();
  if (diffMs < 0) {
    throw new AppError('resolvedAt cannot be earlier than createdAt', 400);
  }

  return {
    resolvedAt: resolvedDate,
    timeToResolveMs: diffMs,
  };
};

module.exports = {
  calculateResolutionFields,
};
