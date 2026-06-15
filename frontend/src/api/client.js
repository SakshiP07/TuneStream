import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export function mediaUrl(path) {
  if (!path) return null;
  const clean = path.replace(/^\.\//, '').replace(/^uploads\//, '');
  return `${API_BASE_URL}/uploads/${clean}`;
}

export function streamUrl(songId) {
  return `${API_BASE_URL}/api/songs/${songId}/stream`;
}

export default api;
