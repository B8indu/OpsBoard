import { useCallback, useState } from 'react';
import DeploymentForm from '../components/DeploymentForm';
import DeploymentList from '../components/DeploymentList';
import ErrorAlert from '../components/ErrorAlert';
import useAuth from '../hooks/useAuth';
import useFetch from '../hooks/useFetch';
import { getErrorMessage } from '../services/api';
import {
  createDeployment,
  deleteDeployment,
  fetchDeployments,
  updateDeployment,
} from '../services/deploymentService';

const EMPTY_FILTERS = {
  environment: '',
  status: '',
  service: '',
};

// Manages viewing, filtering, creating, editing, and deleting deployments.
const DeploymentsPage = () => {
  const { user } = useAuth();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showForm, setShowForm] = useState(false);
  const [editingDeployment, setEditingDeployment] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const loadDeployments = useCallback(() => fetchDeployments(filters), [filters]);
  const { data: deployments, loading, error, refetch } = useFetch(loadDeployments);

  // Updates an active filter field and triggers a fresh API fetch.
  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  // Resets all deployment filters back to their empty defaults.
  const handleClearFilters = () => {
    setFilters(EMPTY_FILTERS);
  };

  // Opens the blank form to create a new deployment.
  const handleStartCreate = () => {
    setEditingDeployment(null);
    setFormError('');
    setShowForm(true);
  };

  // Opens the form pre-filled with the selected deployment for editing.
  const handleStartEdit = (deployment) => {
    setEditingDeployment(deployment);
    setFormError('');
    setShowForm(true);
  };

  // Closes the create/edit form and clears form state.
  const handleCancelForm = () => {
    setEditingDeployment(null);
    setFormError('');
    setShowForm(false);
  };

  // Saves a new or updated deployment and refreshes the list.
  const handleFormSubmit = async (payload) => {
    setIsSubmitting(true);
    setFormError('');
    setActionError('');

    try {
      if (editingDeployment) {
        await updateDeployment(editingDeployment._id, payload);
      } else {
        await createDeployment(payload);
      }

      setShowForm(false);
      setEditingDeployment(null);
      refetch();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save deployment.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirms and deletes a deployment record, then refreshes the list.
  const handleDelete = async (deployment) => {
    const confirmed = window.confirm(
      `Delete deployment "${deployment.serviceName} (${deployment.version})"?`
    );
    if (!confirmed) {
      return;
    }

    setDeletingId(deployment._id);
    setActionError('');

    try {
      await deleteDeployment(deployment._id);
      if (editingDeployment?._id === deployment._id) {
        handleCancelForm();
      }
      refetch();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to delete deployment.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Deployments</h1>
          <p className="page-subtitle">Track releases across dev, staging, and production.</p>
        </div>
        {!showForm && (
          <button type="button" className="btn btn-primary" onClick={handleStartCreate}>
            + Log Deployment
          </button>
        )}
      </div>

      <ErrorAlert message={actionError} />

      {showForm && (
        <DeploymentForm
          initialData={editingDeployment}
          defaultDeployedBy={user?.name || ''}
          onSubmit={handleFormSubmit}
          onCancel={handleCancelForm}
          isSubmitting={isSubmitting}
          serverError={formError}
        />
      )}

      <div className="card">
        <div className="filter-bar">
          <div className="form-field">
            <label htmlFor="filter-service">Search Service</label>
            <input
              id="filter-service"
              name="service"
              type="text"
              value={filters.service}
              onChange={handleFilterChange}
              placeholder="e.g. payments"
            />
          </div>

          <div className="form-field">
            <label htmlFor="filter-environment">Environment</label>
            <select
              id="filter-environment"
              name="environment"
              value={filters.environment}
              onChange={handleFilterChange}
            >
              <option value="">All environments</option>
              <option value="dev">dev</option>
              <option value="staging">staging</option>
              <option value="production">production</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="filter-status">Status</label>
            <select
              id="filter-status"
              name="status"
              value={filters.status}
              onChange={handleFilterChange}
            >
              <option value="">All statuses</option>
              <option value="success">success</option>
              <option value="failed">failed</option>
              <option value="rolled-back">rolled-back</option>
            </select>
          </div>

          <button type="button" className="btn btn-secondary" onClick={handleClearFilters}>
            Clear Filters
          </button>
        </div>
      </div>

      <DeploymentList
        deployments={deployments || []}
        loading={loading}
        error={error}
        onRetry={refetch}
        onEdit={handleStartEdit}
        onDelete={handleDelete}
        deletingId={deletingId}
      />
    </section>
  );
};

export default DeploymentsPage;
