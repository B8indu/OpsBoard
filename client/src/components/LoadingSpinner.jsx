// Displays an accessible spinner and message while async data is loading.
const LoadingSpinner = ({ message = 'Loading...' }) => (
  <div className="loading-state" role="status" aria-live="polite">
    <span className="spinner" aria-hidden="true" />
    <span>{message}</span>
  </div>
);

export default LoadingSpinner;
