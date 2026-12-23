import apiClient from '../../services/apiClient.js';

export async function getAdminDashboard() {
  const { data } = await apiClient.get('/dashboard/admin');
  return data.data;
}

export async function getTeacherDashboard() {
  const { data } = await apiClient.get('/dashboard/teacher');
  return data.data;
}
