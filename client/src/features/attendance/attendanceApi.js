import apiClient from '../../services/apiClient.js';

export async function getAttendanceRegister(params) {
  const { data } = await apiClient.get('/attendance', { params });
  return data.data;
}

export async function submitAttendanceRegister(payload) {
  const { data } = await apiClient.post('/attendance/bulk', payload);
  return data.data;
}

export async function correctAttendance(id, payload) {
  const { data } = await apiClient.put(`/attendance/${id}`, payload);
  return data.data;
}

export async function getAttendanceHistory(params) {
  const { data } = await apiClient.get('/attendance/history', { params });
  return data.data;
}
