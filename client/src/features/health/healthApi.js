import apiClient from '../../services/apiClient.js';

export async function fetchHealthStatus({ signal } = {}) {
  const response = await apiClient.get('/health', { signal });
  return response.data;
}

export async function fetchReadinessStatus({ signal } = {}) {
  const response = await apiClient.get('/ready', { signal });
  return response.data;
}
