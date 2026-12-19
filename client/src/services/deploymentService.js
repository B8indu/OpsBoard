import api from './api';

// Fetches deployments matching optional environment, status, and service filters.
export const fetchDeployments = async (filters = {}) => {
  const params = {};
  if (filters.environment) params.environment = filters.environment;
  if (filters.status) params.status = filters.status;
  if (filters.service?.trim()) params.service = filters.service.trim();

  const response = await api.get('/deployments', { params });
  return response.data.data;
};

// Creates a new deployment record.
export const createDeployment = async (payload) => {
  const response = await api.post('/deployments', payload);
  return response.data.data;
};

// Updates an existing deployment record by ID.
export const updateDeployment = async (id, payload) => {
  const response = await api.put(`/deployments/${id}`, payload);
  return response.data.data;
};

// Deletes a deployment record by ID.
export const deleteDeployment = async (id) => {
  const response = await api.delete(`/deployments/${id}`);
  return response.data.data;
};
