import axios from 'axios';
import type { PostMedia } from '../types';

function resolveApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '/api/v1').trim().replace(/\/+$/, '');
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw.endsWith('/api/v1') ? raw : `${raw}/api/v1`;
  }
  return raw;
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('hobbyroom_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      const hadToken = Boolean(localStorage.getItem('hobbyroom_access_token'));
      if (hadToken && !err.config?.url?.includes('/auth/login')) {
        localStorage.removeItem('hobbyroom_access_token');
        localStorage.removeItem('hobbyroom_refresh_token');
      }
    }
    return Promise.reject(err);
  },
);

export function getApiError(err: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.error?.message || fallback;
  }
  return fallback;
}

export type UploadFolder = 'records' | 'profiles' | 'hobby-spaces' | 'projects' | 'communities';

export async function uploadMediaFile(
  file: File,
  folder: UploadFolder = 'records',
  onProgress?: (percent: number) => void,
): Promise<Omit<PostMedia, 'id' | 'sort_order'>> {
  const form = new FormData();
  form.append('file', file);
  form.append('folder', folder);
  const res = await api.post('/media/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (evt) => {
      if (evt.total && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    },
  });
  return res.data.data;
}
