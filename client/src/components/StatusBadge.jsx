// Renders a styled pill badge for environments, statuses, and severities.
const StatusBadge = ({ value }) => {
  if (!value) {
    return null;
  }

  const label = value.replace('-', ' ');
  return <span className={`badge badge-${value}`}>{label}</span>;
};

export default StatusBadge;
