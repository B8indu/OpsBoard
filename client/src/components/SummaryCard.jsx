// Renders a single metric card used on the OpsBoard dashboard.
const SummaryCard = ({ label, value, subtitle }) => (
  <div className="summary-card">
    <div className="summary-label">{label}</div>
    <div className="summary-value">{value}</div>
    {subtitle && <div className="summary-subtitle">{subtitle}</div>}
  </div>
);

export default SummaryCard;
