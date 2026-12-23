import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.PROD ? '/api' : (import.meta.env.VITE_API_BASE_URL || '/api'),
  withCredentials: true,
  timeout: 10000,
  headers: {
    Accept: 'application/json',
  },
});

let csrfToken = null;
let csrfTokenRequest = null;

export function getCsrfToken() {
  return csrfToken;
}

export function setCsrfToken(token) {
  csrfToken = typeof token === 'string' ? token : null;
}

export async function ensureCsrfToken() {
  if (csrfToken) return csrfToken;
  if (!csrfTokenRequest) {
    const request = apiClient.get('/auth/csrf-token').then((response) => {
      const token = response.data?.data?.csrfToken;
      if (typeof token !== 'string' || token.length === 0) {
        throw new Error('The authentication service did not return a CSRF token.');
      }
      setCsrfToken(token);
      return token;
    });
    let pendingRequest;
    pendingRequest = request.finally(() => {
      if (csrfTokenRequest === pendingRequest) csrfTokenRequest = null;
    });
    csrfTokenRequest = pendingRequest;
  }
  return csrfTokenRequest;
}

apiClient.interceptors.request.use(async (config) => {
  const stateChangingMethods = new Set(['post', 'put', 'patch', 'delete']);
  if (stateChangingMethods.has((config.method || '').toLowerCase())) {
    config.headers['X-CSRF-Token'] = await ensureCsrfToken();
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
