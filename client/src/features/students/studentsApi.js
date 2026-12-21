import apiClient from '../../services/apiClient.js';

export async function listStudents(params = {}) {
  const { data } = await apiClient.get('/students', { params });
  return data.data;
}

export async function createStudent(payload) {
  const { data } = await apiClient.post('/students', payload);
  return data.data;
}

export async function getStudent(id) {
  const { data } = await apiClient.get(`/students/${id}`);
  return data.data;
}

export async function updateStudent(id, payload) {
  const { data } = await apiClient.put(`/students/${id}`, payload);
  return data.data;
}

export async function updateStudentStatus(id, status) {
  const { data } = await apiClient.patch(`/students/${id}/status`, { status });
  return data.data;
}

export async function listEnrollments(params = {}) {
  const { data } = await apiClient.get('/enrollments', { params });
  return data.data;
}

export async function createEnrollment(payload) {
  const { data } = await apiClient.post('/enrollments', payload);
  return data.data;
}

export async function updateEnrollmentStatus(id, closureReason) {
  const { data } = await apiClient.patch(`/enrollments/${id}/status`, {
    status: 'completed',
    closureReason,
  });
  return data.data;
}

export async function transferEnrollment(payload) {
  const { data } = await apiClient.post('/enrollments/transfer', payload);
  return data.data;
}

export async function getClassRoster(classGroupId) {
  const { data } = await apiClient.get(`/class-groups/${classGroupId}/roster`);
  return data.data;
}
