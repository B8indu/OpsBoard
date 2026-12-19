import { useCallback, useState } from 'react';
import ErrorAlert from '../components/ErrorAlert';
import IncidentForm from '../components/IncidentForm';
import IncidentList from '../components/IncidentList';
import useFetch from '../hooks/useFetch';
import { getErrorMessage } from '../services/api';
import {
  createIncident,
  deleteIncident,
  fetchIncidents,
  updateIncident,
} from '../services/incidentService';

const EMPTY_FILTERS = {
  status: '',
  severity: '',
  service: '',
};

// Manages viewing, filtering, creating, editing, and deleting incidents.
const IncidentsPage = () => {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showForm, setShowForm] = useState(false);
  const [editingIncident, setEditingIncident] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const loadIncidents = useCallback(() => fetchIncidents(filters), [filters]);
  const { data: incidents, loading, error, refetch } = useFetch(loadIncidents);

  // Updates an active filter field and triggers a fresh API fetch.
  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  // Resets all incident filters back to their empty defaults.
  const handleClearFilters = () => {
    setFilters(EMPTY_FILTERS);
  };

  // Opens the blank form to report a new incident.
  const handleStartCreate = () => {
    setEditingIncident(null);
    setFormError('');
    setShowForm(true);
  };

  // Opens the form pre-filled with the selected incident for editing.
  const handleStartEdit = (incident) => {
    setEditingIncident(incident);
    setFormError('');
    setShowForm(true);
  };

  // Closes the create/edit form and clears form state.
  const handleCancelForm = () => {
    setEditingIncident(null);
    setFormError('');
    setShowForm(false);
  };

  // Saves a new or updated incident and refreshes the list.
  const handleFormSubmit = async (payload) => {
    setIsSubmitting(true);
    setFormError('');
    setActionError('');

    try {
      if (editingIncident) {
        await updateIncident(editingIncident._id, payload);
      } else {
        await createIncident(payload);
      }

      setShowForm(false);
      setEditingIncident(null);
      refetch();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save incident.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirms and deletes an incident record, then refreshes the list.
  const handleDelete = async (incident) => {
    const confirmed = window.confirm(`Delete incident "${incident.title}"?`);
    if (!confirmed) {
      return;
    }

    setDeletingId(incident._id);
    setActionError('');

    try {
      await deleteIncident(incident._id);
      if (editingIncident?._id === incident._id) {
        handleCancelForm();
      }
      refetch();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to delete incident.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Incidents</h1>
          <p className="page-subtitle">
            Monitor outages, track fixes, and measure time to resolve.
          </p>
        </div>
        {!showForm && (
          <button type="button" className="btn btn-primary" onClick={handleStartCreate}>
            + Report Incident
          </button>
        )}
      </div>

      <ErrorAlert message={actionError} />

      {showForm && (
        <IncidentForm
          initialData={editingIncident}
          onSubmit={handleFormSubmit}
          onCancel={handleCancelForm}
          isSubmitting={isSubmitting}
          serverError={formError}
        />
      )}

      <div className="card">
        <div className="filter-bar">
          <div className="form-field">
            <label htmlFor="incident-filter-service">Search Service</label>
            <input
              id="incident-filter-service"
              name="service"
              type="text"
              value={filters.service}
              onChange={handleFilterChange}
              placeholder="e.g. auth-service"
            />
          </div>

          <div className="form-field">
            <label htmlFor="incident-filter-status">Status</label>
            <select
              id="incident-filter-status"
              name="status"
              value={filters.status}
              onChange={handleFilterChange}
            >
              <option value="">All statuses</option>
              <option value="open">open</option>
              <option value="investigating">investigating</option>
              <option value="resolved">resolved</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="incident-filter-severity">Severity</label>
            <select
              id="incident-filter-severity"
              name="severity"
              value={filters.severity}
              onChange={handleFilterChange}
            >
              <option value="">All severities</option>
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
              <option value="critical">critical</option>
            </select>
          </div>

          <button type="button" className="btn btn-secondary" onClick={handleClearFilters}>
            Clear Filters
          </button>
        </div>
      </div>

      <IncidentList
        incidents={incidents || []}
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

export default IncidentsPage;
