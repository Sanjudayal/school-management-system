import apiClient from '../../services/apiClient.js';

export async function getSchoolSettings() {
  const { data } = await apiClient.get('/school');
  return data.data;
}

export async function updateSchoolSettings(payload) {
  const { data } = await apiClient.patch('/school', payload);
  return data.data;
}
