import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  timeout: 10000,
  headers: {
    Accept: 'application/json',
  },
});

export function getApiErrorMessage(error) {
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.request) {
    return 'Unable to reach the backend server. Ensure Express is running on the configured port.';
  }
  return error.message || 'An unexpected request error occurred.';
}

export default apiClient;
