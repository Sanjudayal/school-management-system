import apiClient, { setCsrfToken } from '../../services/apiClient.js';

export async function getCsrfToken() {
  const response = await apiClient.get('/auth/csrf-token');
  const token = response.data?.data?.csrfToken;
  if (typeof token !== 'string') {
    throw new Error('The authentication service did not return a CSRF token.');
  }
  setCsrfToken(token);
  return token;
}

export async function login(email, password) {
  await getCsrfToken();
  const response = await apiClient.post('/auth/login', { email, password });
  const user = response.data?.data?.user;
  setCsrfToken(response.data?.data?.csrfToken || null);
  if (!user) {
    throw new Error('The authentication service did not return a user.');
  }
  return user;
}

export async function logout() {
  await getCsrfToken();
  const response = await apiClient.post('/auth/logout');
  setCsrfToken(null);
  return response.data;
}

export async function getCurrentUser() {
  const response = await apiClient.get('/auth/me');
  return response.data?.data?.user || null;
}

export async function changePassword(currentPassword, newPassword) {
  await getCsrfToken();
  const response = await apiClient.patch('/auth/password', {
    currentPassword,
    newPassword,
  });
  setCsrfToken(null);
  return response.data;
}
