import api from './api';

// Fetches incidents matching optional status, severity, and service filters.
export const fetchIncidents = async (filters = {}) => {
  const params = {};
  if (filters.status) params.status = filters.status;
  if (filters.severity) params.severity = filters.severity;
  if (filters.service?.trim()) params.service = filters.service.trim();

  const response = await api.get('/incidents', { params });
  return response.data.data;
};

// Creates a new incident record.
export const createIncident = async (payload) => {
  const response = await api.post('/incidents', payload);
  return response.data.data;
};

// Updates an existing incident record by ID.
export const updateIncident = async (id, payload) => {
  const response = await api.put(`/incidents/${id}`, payload);
  return response.data.data;
};

// Deletes an incident record by ID.
export const deleteIncident = async (id) => {
  const response = await api.delete(`/incidents/${id}`);
  return response.data.data;
};
