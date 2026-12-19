import { useState } from 'react';
import ErrorAlert from './ErrorAlert';
import LoadingSpinner from './LoadingSpinner';
import StatusBadge from './StatusBadge';
import { getErrorMessage } from '../services/api';
import { searchWithAI } from '../services/aiService';
import { formatDate, formatDuration } from '../utils/formatters';

const MAX_QUERY_LENGTH = 300;

// Turns validated filter object fields into display chips for the UI.
const buildFilterChips = (filters) => {
  if (!filters) {
    return [];
  }

  const chips = [];
  if (filters.environment) chips.push({ key: 'environment', label: `environment: ${filters.environment}` });
  if (filters.status) chips.push({ key: 'status', label: `status: ${filters.status}` });
  if (filters.severity) chips.push({ key: 'severity', label: `severity: ${filters.severity}` });
  if (filters.service) chips.push({ key: 'service', label: `service: ${filters.service}` });
  if (filters.dateRange?.from) chips.push({ key: 'from', label: `from: ${filters.dateRange.from}` });
  if (filters.dateRange?.to) chips.push({ key: 'to', label: `to: ${filters.dateRange.to}` });

  return chips;
};

// Natural-language search card that displays AI-interpreted filters as chips and matching records.
const AiSearchBar = () => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  // Validates the query and fetches interpreted filters and matching records from the API.
  const handleSearch = async (event) => {
    event.preventDefault();
    const trimmed = query.trim();

    if (!trimmed) {
      setError('Enter a search query first.');
      return;
    }

    if (trimmed.length > MAX_QUERY_LENGTH) {
      setError(`Query cannot exceed ${MAX_QUERY_LENGTH} characters.`);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await searchWithAI(trimmed);
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err, 'AI search failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  // Clears the search input, errors, chips, and displayed results.
  const handleClear = () => {
    setQuery('');
    setError('');
    setResult(null);
  };

  const chips = buildFilterChips(result?.filters);
  const deployments = result?.deployments || [];
  const incidents = result?.incidents || [];
  const hasMatches = deployments.length > 0 || incidents.length > 0;

  return (
    <div className="card">
      <div className="ai-card-header">
        <h2>Natural-Language Search</h2>
        <span className="ai-label">AI suggestion</span>
      </div>

      <form className="ai-search-form" onSubmit={handleSearch} noValidate>
        <input
          type="text"
          aria-label="Natural-language search query"
          value={query}
          maxLength={MAX_QUERY_LENGTH}
          onChange={(event) => {
            setQuery(event.target.value);
            if (error) setError('');
          }}
          placeholder='Try: "failed production deployments for payments last 7 days"'
        />
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Searching...' : 'Search with AI'}
        </button>
        {(query || result || error) && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleClear}
            disabled={loading}
          >
            Clear
          </button>
        )}
      </form>

      <ErrorAlert message={error} />

      {loading && <LoadingSpinner message="Interpreting search query..." />}

      {!loading && result && (
        <div className="ai-results">
          <div className="ai-chips-row">
            <span className="field-hint">Interpreted filters (AI suggestion):</span>
            <div className="ai-chips">
              {chips.length > 0 ? (
                chips.map((chip) => (
                  <span key={chip.key} className="ai-chip">
                    {chip.label}
                  </span>
                ))
              ) : (
                <span className="ai-chip">All recent records</span>
              )}
            </div>
          </div>

          {!hasMatches ? (
            <div className="empty-state">
              <p>No deployments or incidents matched those filters.</p>
            </div>
          ) : (
            <>
              {deployments.length > 0 && (
                <div>
                  <h3 className="ai-results-heading">
                    Deployments ({deployments.length})
                  </h3>
                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Service</th>
                          <th>Version</th>
                          <th>Environment</th>
                          <th>Status</th>
                          <th>Deployed At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deployments.map((dep) => (
                          <tr key={dep._id}>
                            <td>
                              <strong>{dep.serviceName}</strong>
                            </td>
                            <td>{dep.version}</td>
                            <td>
                              <StatusBadge value={dep.environment} />
                            </td>
                            <td>
                              <StatusBadge value={dep.status} />
                            </td>
                            <td>{formatDate(dep.deployedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {incidents.length > 0 && (
                <div>
                  <h3 className="ai-results-heading">
                    Incidents ({incidents.length})
                  </h3>
                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Title</th>
                          <th>Service</th>
                          <th>Severity</th>
                          <th>Status</th>
                          <th>Created At</th>
                          <th>Time to Resolve</th>
                        </tr>
                      </thead>
                      <tbody>
                        {incidents.map((inc) => (
                          <tr key={inc._id}>
                            <td>
                              <strong>{inc.title}</strong>
                            </td>
                            <td>{inc.relatedService}</td>
                            <td>
                              <StatusBadge value={inc.severity} />
                            </td>
                            <td>
                              <StatusBadge value={inc.status} />
                            </td>
                            <td>{formatDate(inc.createdAt)}</td>
                            <td>
                              {inc.timeToResolveMs !== null &&
                              inc.timeToResolveMs !== undefined
                                ? formatDuration(inc.timeToResolveMs)
                                : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default AiSearchBar;
