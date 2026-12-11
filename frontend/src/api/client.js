import axios from 'axios';

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL
  || (import.meta.env.DEV ? 'http://localhost:8000' : '')
).replace(/\/$/, '');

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
  if (/^https?:\/\//i.test(path) || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  const clean = path.replace(/^\.\//, '').replace(/^uploads\//, '');
  return `${API_BASE_URL}/uploads/${clean}`;
}

export function streamUrl(songId) {
  return `${API_BASE_URL}/api/songs/${songId}/stream`;
}

export function resolvePlayUrl(url, songId) {
  if (!url) return streamUrl(songId);
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/')) return `${API_BASE_URL}${url}`;
  return `${API_BASE_URL}/${url}`;
}

export default api;
