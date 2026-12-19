import api from './api';

// Registers a new user account and returns the token and user profile.
export const registerUser = async (payload) => {
  const response = await api.post('/auth/register', payload);
  return response.data.data;
};

// Logs in a user with email and password and returns the token and user profile.
export const loginUser = async (payload) => {
  const response = await api.post('/auth/login', payload);
  return response.data.data;
};

// Fetches the currently authenticated user profile using the stored JWT.
export const fetchCurrentUser = async () => {
  const response = await api.get('/auth/me');
  return response.data.data.user;
};
