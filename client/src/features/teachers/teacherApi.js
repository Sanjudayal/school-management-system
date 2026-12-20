import apiClient from '../../services/apiClient.js';

export async function listTeachers(params = {}) {
  const { data } = await apiClient.get('/teachers', { params });
  return data.data;
}

export async function createTeacher(payload) {
  const { data } = await apiClient.post('/teachers', payload);
  return data.data;
}

export async function getTeacher(id) {
  const { data } = await apiClient.get(`/teachers/${id}`);
  return data.data;
}

export async function updateTeacher(id, payload) {
  const { data } = await apiClient.put(`/teachers/${id}`, payload);
  return data.data;
}

export async function updateTeacherStatus(id, status) {
  const { data } = await apiClient.patch(`/teachers/${id}/status`, { status });
  return data.data;
}

export async function resetTeacherPassword(id, payload) {
  const { data } = await apiClient.patch(`/teachers/${id}/password`, payload);
  return data.data;
}
