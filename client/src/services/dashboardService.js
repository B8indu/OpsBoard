import api from './api';

// Fetches aggregated deployment and incident metrics for the dashboard.
export const fetchDashboardStats = async () => {
  const response = await api.get('/dashboard');
  return response.data.data;
};
