import { useEffect, useState } from 'react';
import ErrorAlert from './ErrorAlert';
import { getErrorMessage } from '../services/api';
import { triageIncident } from '../services/aiService';
import { toDateTimeLocalValue } from '../utils/formatters';

const SEVERITIES = ['low', 'medium', 'high', 'critical'];
const INCIDENT_STATUSES = ['open', 'investigating', 'resolved'];

// Builds initial form state from an existing incident (edit mode) or defaults (create mode).
const getInitialFormValues = (initialData) => ({
  title: initialData?.title || '',
  description: initialData?.description || '',
  severity: initialData?.severity || 'medium',
  status: initialData?.status || 'open',
  relatedService: initialData?.relatedService || '',
  createdAt: toDateTimeLocalValue(initialData?.createdAt),
  resolvedAt: toDateTimeLocalValue(initialData?.resolvedAt),
});

// Validates incident form inputs before sending them to the API.
const validateIncidentForm = (values) => {
  const errors = {};

  if (!values.title.trim()) {
    errors.title = 'Title is required.';
  } else if (values.title.trim().length > 120) {
    errors.title = 'Title cannot exceed 120 characters.';
  }

  if (values.description.trim().length > 1000) {
    errors.description = 'Description cannot exceed 1000 characters.';
  }

  if (!SEVERITIES.includes(values.severity)) {
    errors.severity = 'Please select a valid severity.';
  }

  if (!INCIDENT_STATUSES.includes(values.status)) {
    errors.status = 'Please select a valid status.';
  }

  if (!values.relatedService.trim()) {
    errors.relatedService = 'Related service is required.';
  } else if (values.relatedService.trim().length > 80) {
    errors.relatedService = 'Related service cannot exceed 80 characters.';
  }

  if (values.createdAt && Number.isNaN(new Date(values.createdAt).getTime())) {
    errors.createdAt = 'Please enter a valid date and time.';
  }

  if (values.status === 'resolved' && values.resolvedAt) {
    if (Number.isNaN(new Date(values.resolvedAt).getTime())) {
      errors.resolvedAt = 'Please enter a valid date and time.';
    } else if (
      values.createdAt &&
      !errors.createdAt &&
      new Date(values.resolvedAt).getTime() < new Date(values.createdAt).getTime()
    ) {
      errors.resolvedAt = 'Resolved time cannot be earlier than created time.';
    }
  }

  return errors;
};

// Form for creating or editing an incident with client-side validation.
const IncidentForm = ({
  initialData = null,
  onSubmit,
  onCancel,
  isSubmitting = false,
  serverError = '',
}) => {
  const isEditing = Boolean(initialData);
  const [values, setValues] = useState(() => getInitialFormValues(initialData));
  const [errors, setErrors] = useState({});
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [aiError, setAiError] = useState('');
  const [hasAiSuggestion, setHasAiSuggestion] = useState(false);

  useEffect(() => {
    setValues(getInitialFormValues(initialData));
    setErrors({});
    setAiError('');
    setHasAiSuggestion(false);
  }, [initialData]);

  // Updates a single form field and clears its inline error message.
  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (name === 'description' && aiError) {
      setAiError('');
    }
  };

  // Requests an AI triage suggestion and populates title and severity without saving.
  const handleSuggestWithAI = async () => {
    const trimmedDescription = values.description.trim();
    if (!trimmedDescription) {
      setAiError('Enter a description first to get an AI suggestion.');
      return;
    }

    setIsSuggesting(true);
    setAiError('');
    setHasAiSuggestion(false);

    try {
      const suggestion = await triageIncident(trimmedDescription);
      setValues((prev) => ({
        ...prev,
        severity: suggestion.suggestedSeverity,
        title: suggestion.summary,
      }));
      setErrors((prev) => ({ ...prev, severity: '', title: '' }));
      setHasAiSuggestion(true);
    } catch (err) {
      setAiError(getErrorMessage(err, 'Unable to get AI suggestion.'));
    } finally {
      setIsSuggesting(false);
    }
  };

  // Validates inputs and passes a normalized payload to the parent submit handler.
  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateIncidentForm(values);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const payload = {
      title: values.title.trim(),
      description: values.description.trim(),
      severity: values.severity,
      status: values.status,
      relatedService: values.relatedService.trim(),
    };

    // Only send timestamps when changed so edits keep the server's exact seconds/milliseconds.
    const initialCreatedAt = toDateTimeLocalValue(initialData?.createdAt);
    if (values.createdAt && values.createdAt !== initialCreatedAt) {
      payload.createdAt = new Date(values.createdAt).toISOString();
    }

    const initialResolvedAt = toDateTimeLocalValue(initialData?.resolvedAt);
    if (
      values.status === 'resolved' &&
      values.resolvedAt &&
      values.resolvedAt !== initialResolvedAt
    ) {
      payload.resolvedAt = new Date(values.resolvedAt).toISOString();
    }

    await onSubmit(payload);
  };

  return (
    <form className="card" onSubmit={handleSubmit} noValidate>
      <h2>{isEditing ? 'Edit Incident' : 'Report Incident'}</h2>
      <ErrorAlert message={serverError} />
      <ErrorAlert message={aiError} />
      {hasAiSuggestion && (
        <div className="ai-notice" role="status">
          <span className="ai-label">AI suggestion</span>
          <span>Title and severity were filled in. Review and edit before saving.</span>
        </div>
      )}

      <div className="form-grid">
        <div className="form-field full-width">
          <label htmlFor="title">Title</label>
          <input
            id="title"
            name="title"
            type="text"
            value={values.title}
            onChange={handleChange}
            placeholder="e.g. Checkout API returning 500 errors"
          />
          {errors.title && <span className="field-error">{errors.title}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="relatedService">Related Service</label>
          <input
            id="relatedService"
            name="relatedService"
            type="text"
            value={values.relatedService}
            onChange={handleChange}
            placeholder="e.g. payments-api"
          />
          {errors.relatedService && <span className="field-error">{errors.relatedService}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="severity">Severity</label>
          <select
            id="severity"
            name="severity"
            value={values.severity}
            onChange={handleChange}
          >
            {SEVERITIES.map((severity) => (
              <option key={severity} value={severity}>
                {severity}
              </option>
            ))}
          </select>
          {errors.severity && <span className="field-error">{errors.severity}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" value={values.status} onChange={handleChange}>
            {INCIDENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
          {errors.status && <span className="field-error">{errors.status}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="createdAt">Created At (optional)</label>
          <input
            id="createdAt"
            name="createdAt"
            type="datetime-local"
            value={values.createdAt}
            onChange={handleChange}
          />
          {errors.createdAt ? (
            <span className="field-error">{errors.createdAt}</span>
          ) : (
            <span className="field-hint">
              {isEditing
                ? 'Leave blank to keep the existing created time.'
                : 'Defaults to current time if left blank.'}
            </span>
          )}
        </div>

        {values.status === 'resolved' && (
          <div className="form-field">
            <label htmlFor="resolvedAt">Resolved At (optional)</label>
            <input
              id="resolvedAt"
              name="resolvedAt"
              type="datetime-local"
              value={values.resolvedAt}
              onChange={handleChange}
            />
            {errors.resolvedAt ? (
              <span className="field-error">{errors.resolvedAt}</span>
            ) : (
              <span className="field-hint">
                {initialData?.status === 'resolved'
                  ? 'Leave blank to keep the existing resolved time.'
                  : 'Leave blank to auto-fill current time and calculate duration.'}
              </span>
            )}
          </div>
        )}

        <div className="form-field full-width">
          <div className="ai-card-header">
            <label htmlFor="description">Description (optional)</label>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSuggestWithAI}
              disabled={isSuggesting || isSubmitting}
            >
              {isSuggesting ? 'Suggesting...' : 'Suggest with AI'}
            </button>
          </div>
          <textarea
            id="description"
            name="description"
            maxLength={1000}
            value={values.description}
            onChange={handleChange}
            placeholder="Impact, symptoms, and root cause notes"
          />
          {errors.description && <span className="field-error">{errors.description}</span>}
        </div>
      </div>

      <div className="form-actions">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={isSubmitting || isSuggesting}
        >
          {isSubmitting
            ? 'Saving...'
            : isEditing
              ? 'Update Incident'
              : 'Create Incident'}
        </button>
        {onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={isSubmitting || isSuggesting}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};

export default IncidentForm;
