// Displays an error message banner with an optional Retry button.
const ErrorAlert = ({ message, onRetry }) => {
  if (!message) {
    return null;
  }

  return (
    <div className="alert-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
};

export default ErrorAlert;
