import axios, { type AxiosRequestConfig } from 'axios';
import type { Paginated, PaginationMeta } from '@/types';

export const TOKEN_KEY = 'arenax.token';
export const UNAUTHORIZED_EVENT = 'arenax:unauthorized';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: { Accept: 'application/json' },
  timeout: 30_000,
});

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && getToken()) {
      setToken(null);
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }
    return Promise.reject(error);
  },
);

export function unwrap<T>(payload: unknown): T {
  if (payload && typeof payload === 'object' && 'success' in payload && 'data' in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.get(url, config);
  return unwrap<T>(response.data);
}

export async function apiPost<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.post(url, data, config);
  return unwrap<T>(response.data);
}

export async function apiPut<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.put(url, data, config);
  return unwrap<T>(response.data);
}

export async function apiPatch<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.patch(url, data, config);
  return unwrap<T>(response.data);
}

export async function apiDelete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.delete(url, config);
  return unwrap<T>(response.data);
}

export async function apiUpload<T>(url: string, formData: FormData): Promise<T> {
  const response = await api.post(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return unwrap<T>(response.data);
}

export async function downloadFile(url: string, filename: string): Promise<void> {
  const response = await api.get(url, { responseType: 'blob' });
  const href = URL.createObjectURL(response.data as Blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

interface PageLike {
  data?: unknown;
  meta?: PaginationMeta;
  current_page?: number;
  last_page?: number;
  per_page?: number;
  total?: number;
}

export function toPage<T>(payload: unknown): Paginated<T> {
  const normalised = unwrap<unknown>(payload);

  if (Array.isArray(normalised)) {
    return { data: normalised as T[] };
  }

  const page = normalised as PageLike | null;

  if (page && Array.isArray(page.data)) {
    const meta: PaginationMeta | undefined =
      page.meta ??
      (page.current_page !== undefined
        ? {
            current_page: page.current_page,
            last_page: page.last_page ?? 1,
            per_page: page.per_page ?? page.data.length,
            total: page.total ?? page.data.length,
          }
        : undefined);

    return { data: page.data as T[], meta };
  }

  return { data: [] };
}

export async function apiPage<T>(url: string, config?: AxiosRequestConfig): Promise<Paginated<T>> {
  const response = await api.get(url, config);
  return toPage<T>(response.data);
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; errors?: Record<string, string[]> }
      | undefined;

    if (data?.errors) {
      const first = Object.values(data.errors)[0]?.[0];
      if (first) return first;
    }

    if (data?.message) return data.message;
  }

  if (error instanceof Error && error.message) return error.message;

  return fallback;
}
