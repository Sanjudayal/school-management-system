import apiClient from '../../services/apiClient.js';

export async function fetchHealthStatus({ signal } = {}) {
  const response = await apiClient.get('/health', { signal });
  return response.data;
}
