import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  timeout: 10000,
  headers: {
    Accept: 'application/json',
  },
});

let csrfToken = null;

export function getCsrfToken() {
  return csrfToken;
}

export function setCsrfToken(token) {
  csrfToken = typeof token === 'string' ? token : null;
}

apiClient.interceptors.request.use((config) => {
  const stateChangingMethods = new Set(['post', 'put', 'patch', 'delete']);
  if (stateChangingMethods.has((config.method || '').toLowerCase()) && csrfToken) {
    config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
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
