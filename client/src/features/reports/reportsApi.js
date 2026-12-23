import apiClient from '../../services/apiClient.js';

export async function getAttendanceReport(params = {}) {
  const { data } = await apiClient.get('/reports/attendance', { params });
  return data.data;
}

export async function getFeeReport(params = {}) {
  const { data } = await apiClient.get('/reports/fees', { params });
  return data.data;
}
