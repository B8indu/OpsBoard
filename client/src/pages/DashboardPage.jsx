import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import AiSearchBar from '../components/AiSearchBar';
import ErrorAlert from '../components/ErrorAlert';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import SummaryCard from '../components/SummaryCard';
import useFetch from '../hooks/useFetch';
import { generateInsights } from '../services/aiService';
import { getErrorMessage } from '../services/api';
import { fetchDashboardStats } from '../services/dashboardService';
import { formatDuration } from '../utils/formatters';

const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'];

// Displays high-level deployment and incident metrics for the logged-in user.
const DashboardPage = () => {
  const loadStats = useCallback(() => fetchDashboardStats(), []);
  const { data: stats, loading, error, refetch } = useFetch(loadStats);
  const [insightsSummary, setInsightsSummary] = useState('');
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');

  // Requests an AI summary generated from aggregated numeric dashboard stats.
  const handleGenerateInsights = async () => {
    setInsightsLoading(true);
    setInsightsError('');

    try {
      const data = await generateInsights();
      setInsightsSummary(data.summary);
    } catch (err) {
      setInsightsError(getErrorMessage(err, 'Unable to generate insights.'));
    } finally {
      setInsightsLoading(false);
    }
  };

  if (loading) {
    return <LoadingSpinner message="Loading dashboard..." />;
  }

  if (error) {
    return <ErrorAlert message={error} onRetry={refetch} />;
  }

  const bySeverity = stats?.incidentsBySeverity || {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };

  const totalIncidents = SEVERITY_ORDER.reduce((sum, key) => sum + (bySeverity[key] || 0), 0);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="page-subtitle">Overview of your deployments and incident health.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={refetch}>
          Refresh
        </button>
      </div>

      <div className="summary-grid">
        <SummaryCard
          label="Total Deployments"
          value={stats?.totalDeployments ?? 0}
        />
        <SummaryCard
          label="Success Rate"
          value={`${stats?.successRate ?? 0}%`}
          subtitle="Percentage of successful deployments"
        />
        <SummaryCard
          label="Open Incidents"
          value={stats?.openIncidentsCount ?? 0}
          subtitle="Includes open & investigating"
        />
        <SummaryCard
          label="Avg Time to Resolve"
          value={formatDuration(stats?.avgTimeToResolveMs)}
          subtitle="Across resolved incidents"
        />
      </div>

      <div className="card">
        <div className="ai-card-header">
          <h2>AI Insights</h2>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleGenerateInsights}
            disabled={insightsLoading}
          >
            {insightsLoading ? 'Generating...' : 'Generate insights'}
          </button>
        </div>

        <ErrorAlert message={insightsError} />

        {insightsLoading && <LoadingSpinner message="Generating summary from metrics..." />}

        {!insightsLoading && insightsSummary && (
          <div>
            <span className="ai-label">AI suggestion</span>
            <p className="ai-summary-text">{insightsSummary}</p>
          </div>
        )}

        {!insightsLoading && !insightsSummary && !insightsError && (
          <p className="field-hint">
            Uses only aggregated numbers (no titles, descriptions, or user data).
          </p>
        )}
      </div>

      <AiSearchBar />

      <div className="card">
        <h2>Incidents by Severity</h2>

        {totalIncidents === 0 ? (
          <div className="empty-state">
            <p>
              <strong>No incidents recorded yet.</strong>
            </p>
            <p>
              Visit <Link to="/incidents">Incidents</Link> to log one, or{' '}
              <Link to="/deployments">Deployments</Link> to track releases.
            </p>
          </div>
        ) : (
          <div className="severity-list">
            {SEVERITY_ORDER.map((severity) => {
              const count = bySeverity[severity] || 0;
              const widthPercent = totalIncidents === 0 ? 0 : (count / totalIncidents) * 100;

              return (
                <div className="severity-row" key={severity}>
                  <StatusBadge value={severity} />
                  <div className="severity-bar-track" aria-hidden="true">
                    <div
                      className={`severity-bar-fill ${severity}`}
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                  <span className="severity-count">{count}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default DashboardPage;
