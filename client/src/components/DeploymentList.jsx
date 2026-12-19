import ErrorAlert from './ErrorAlert';
import LoadingSpinner from './LoadingSpinner';
import StatusBadge from './StatusBadge';
import { formatDate } from '../utils/formatters';

// Displays deployments in a responsive table with loading, error, empty, and action states.
const DeploymentList = ({
  deployments,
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
        <LoadingSpinner message="Loading deployments..." />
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

  if (!deployments || deployments.length === 0) {
    return (
      <div className="card empty-state">
        <p>
          <strong>No deployments found</strong>
        </p>
        <p>Log a new deployment or adjust your active filters.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="table-wrapper">
        <table className="data-table">
          <thead>
            <tr>
              <th>Service</th>
              <th>Version</th>
              <th>Environment</th>
              <th>Status</th>
              <th>Deployed By</th>
              <th>Deployed At</th>
              <th>Notes</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {deployments.map((deployment) => (
              <tr key={deployment._id}>
                <td>
                  <strong>{deployment.serviceName}</strong>
                </td>
                <td>{deployment.version}</td>
                <td>
                  <StatusBadge value={deployment.environment} />
                </td>
                <td>
                  <StatusBadge value={deployment.status} />
                </td>
                <td>{deployment.deployedBy}</td>
                <td>{formatDate(deployment.deployedAt)}</td>
                <td className="notes-cell">{deployment.notes || '-'}</td>
                <td>
                  <div className="table-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onEdit(deployment)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={deletingId === deployment._id}
                      onClick={() => onDelete(deployment)}
                    >
                      {deletingId === deployment._id ? 'Deleting...' : 'Delete'}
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

export default DeploymentList;
