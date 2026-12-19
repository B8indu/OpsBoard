import ErrorAlert from './ErrorAlert';
import LoadingSpinner from './LoadingSpinner';
import StatusBadge from './StatusBadge';
import { formatDate, formatDuration } from '../utils/formatters';

// Displays incidents in a responsive table with resolution times and action buttons.
const IncidentList = ({
  incidents,
  loading,
  error,
  onRetry,
  onEdit,
  onDelete,
  deletingId = null,
}) => {
  if (loading) {
    return (
      <div className="card">
        <LoadingSpinner message="Loading incidents..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="card">
        <ErrorAlert message={error} onRetry={onRetry} />
      </div>
    );
  }

  if (!incidents || incidents.length === 0) {
    return (
      <div className="card empty-state">
        <p>
          <strong>No incidents found</strong>
        </p>
        <p>Report a new incident or adjust your active filters.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="table-wrapper">
        <table className="data-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Service</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Created At</th>
              <th>Resolved At</th>
              <th>Time to Resolve</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((incident) => (
              <tr key={incident._id}>
                <td className="notes-cell">
                  <strong>{incident.title}</strong>
                  {incident.description && (
                    <div className="cell-secondary">{incident.description}</div>
                  )}
                </td>
                <td>{incident.relatedService}</td>
                <td>
                  <StatusBadge value={incident.severity} />
                </td>
                <td>
                  <StatusBadge value={incident.status} />
                </td>
                <td>{formatDate(incident.createdAt)}</td>
                <td>{formatDate(incident.resolvedAt)}</td>
                <td>
                  {incident.timeToResolveMs !== null &&
                  incident.timeToResolveMs !== undefined
                    ? formatDuration(incident.timeToResolveMs)
                    : '-'}
                </td>
                <td>
                  <div className="table-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onEdit(incident)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={deletingId === incident._id}
                      onClick={() => onDelete(incident)}
                    >
                      {deletingId === incident._id ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default IncidentList;
