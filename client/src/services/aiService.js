import api from './api';

// Requests an AI-suggested severity and title summary from an incident description.
export const triageIncident = async (description) => {
  const response = await api.post('/ai/triage', { description });
  return response.data.data;
};

// Runs a natural-language search query through the backend AI filter parser.
export const searchWithAI = async (query) => {
  const response = await api.post('/ai/search', { query });
  return response.data.data;
};

// Requests a 3-4 sentence AI summary based only on aggregated dashboard numbers.
export const generateInsights = async () => {
  const response = await api.post('/ai/insights');
  return response.data.data;
};
