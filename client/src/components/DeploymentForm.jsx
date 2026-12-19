import { useEffect, useState } from 'react';
import ErrorAlert from './ErrorAlert';
import { toDateTimeLocalValue } from '../utils/formatters';

const ENVIRONMENTS = ['dev', 'staging', 'production'];
const DEPLOYMENT_STATUSES = ['success', 'failed', 'rolled-back'];

// Builds initial form state from an existing deployment (edit mode) or defaults (create mode).
const getInitialFormValues = (initialData, defaultDeployedBy) => ({
  serviceName: initialData?.serviceName || '',
  version: initialData?.version || '',
  environment: initialData?.environment || 'dev',
  status: initialData?.status || 'success',
  deployedBy: initialData?.deployedBy || defaultDeployedBy || '',
  deployedAt: toDateTimeLocalValue(initialData?.deployedAt),
  notes: initialData?.notes || '',
});

// Validates deployment form inputs before sending them to the API.
const validateDeploymentForm = (values) => {
  const errors = {};

  if (!values.serviceName.trim()) {
    errors.serviceName = 'Service name is required.';
  } else if (values.serviceName.trim().length > 80) {
    errors.serviceName = 'Service name cannot exceed 80 characters.';
  }

  if (!values.version.trim()) {
    errors.version = 'Version is required.';
  } else if (values.version.trim().length > 40) {
    errors.version = 'Version cannot exceed 40 characters.';
  }

  if (!ENVIRONMENTS.includes(values.environment)) {
    errors.environment = 'Please select a valid environment.';
  }

  if (!DEPLOYMENT_STATUSES.includes(values.status)) {
    errors.status = 'Please select a valid status.';
  }

  if (!values.deployedBy.trim()) {
    errors.deployedBy = 'Deployed by is required.';
  } else if (values.deployedBy.trim().length > 80) {
    errors.deployedBy = 'Deployed by cannot exceed 80 characters.';
  }

  if (values.deployedAt && Number.isNaN(new Date(values.deployedAt).getTime())) {
    errors.deployedAt = 'Please enter a valid date and time.';
  }

  if (values.notes.trim().length > 500) {
    errors.notes = 'Notes cannot exceed 500 characters.';
  }

  return errors;
};

// Form for creating or editing a deployment with client-side validation.
const DeploymentForm = ({
  initialData = null,
  defaultDeployedBy = '',
  onSubmit,
  onCancel,
  isSubmitting = false,
  serverError = '',
}) => {
  const isEditing = Boolean(initialData);
  const [values, setValues] = useState(() =>
    getInitialFormValues(initialData, defaultDeployedBy)
  );
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setValues(getInitialFormValues(initialData, defaultDeployedBy));
    setErrors({});
  }, [initialData, defaultDeployedBy]);

  // Updates a single form field and clears its inline error message.
  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  // Validates inputs and passes a normalized payload to the parent submit handler.
  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateDeploymentForm(values);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const payload = {
      serviceName: values.serviceName.trim(),
      version: values.version.trim(),
      environment: values.environment,
      status: values.status,
      deployedBy: values.deployedBy.trim(),
      notes: values.notes.trim(),
    };

    // Only send deployedAt when changed so edits keep the server's exact seconds/milliseconds.
    const initialDeployedAt = toDateTimeLocalValue(initialData?.deployedAt);
    if (values.deployedAt && values.deployedAt !== initialDeployedAt) {
      payload.deployedAt = new Date(values.deployedAt).toISOString();
    }

    await onSubmit(payload);
  };

  return (
    <form className="card" onSubmit={handleSubmit} noValidate>
      <h2>{isEditing ? 'Edit Deployment' : 'Log Deployment'}</h2>
      <ErrorAlert message={serverError} />

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="serviceName">Service Name</label>
          <input
            id="serviceName"
            name="serviceName"
            type="text"
            value={values.serviceName}
            onChange={handleChange}
            placeholder="e.g. payments-api"
          />
          {errors.serviceName && <span className="field-error">{errors.serviceName}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="version">Version</label>
          <input
            id="version"
            name="version"
            type="text"
            value={values.version}
            onChange={handleChange}
            placeholder="e.g. 1.4.2"
          />
          {errors.version && <span className="field-error">{errors.version}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="environment">Environment</label>
          <select
            id="environment"
            name="environment"
            value={values.environment}
            onChange={handleChange}
          >
            {ENVIRONMENTS.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>
          {errors.environment && <span className="field-error">{errors.environment}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" value={values.status} onChange={handleChange}>
            {DEPLOYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
          {errors.status && <span className="field-error">{errors.status}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="deployedBy">Deployed By</label>
          <input
            id="deployedBy"
            name="deployedBy"
            type="text"
            value={values.deployedBy}
            onChange={handleChange}
            placeholder="Developer name"
          />
          {errors.deployedBy && <span className="field-error">{errors.deployedBy}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="deployedAt">Deployed At (optional)</label>
          <input
            id="deployedAt"
            name="deployedAt"
            type="datetime-local"
            value={values.deployedAt}
            onChange={handleChange}
          />
          {errors.deployedAt ? (
            <span className="field-error">{errors.deployedAt}</span>
          ) : (
            <span className="field-hint">
              {isEditing
                ? 'Leave blank to keep the existing deployment time.'
                : 'Defaults to current time if left blank.'}
            </span>
          )}
        </div>

        <div className="form-field full-width">
          <label htmlFor="notes">Notes (optional)</label>
          <textarea
            id="notes"
            name="notes"
            value={values.notes}
            onChange={handleChange}
            placeholder="Short summary of changes or rollback reason"
          />
          {errors.notes && <span className="field-error">{errors.notes}</span>}
        </div>
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
          {isSubmitting
            ? 'Saving...'
            : isEditing
              ? 'Update Deployment'
              : 'Create Deployment'}
        </button>
        {onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};

export default DeploymentForm;
