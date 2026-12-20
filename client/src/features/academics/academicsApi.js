import apiClient from '../../services/apiClient.js';

export async function listAcademicYears() {
  const { data } = await apiClient.get('/academic-years');
  return data.data;
}

export async function createAcademicYear(payload) {
  const { data } = await apiClient.post('/academic-years', payload);
  return data.data;
}

export async function activateAcademicYear(id) {
  const { data } = await apiClient.patch(`/academic-years/${id}/activate`);
  return data.data;
}

export async function listClassGroups(params = {}) {
  const { data } = await apiClient.get('/class-groups', { params });
  return data.data;
}

export async function createClassGroup(payload) {
  const { data } = await apiClient.post('/class-groups', payload);
  return data.data;
}

export async function updateClassGroup(id, payload) {
  const { data } = await apiClient.put(`/class-groups/${id}`, payload);
  return data.data;
}

export async function updateClassTeacher(id, classTeacherId) {
  const { data } = await apiClient.patch(`/class-groups/${id}/class-teacher`, { classTeacherId });
  return data.data;
}
