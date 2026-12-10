import axios from 'axios';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://cyber-threat-system-2.onrender.com/api';

const API = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

// In-memory token management to prevent SecureStore disk I/O deadlocks on Android
let authToken = null;

export const setAuthToken = (token) => {
  authToken = token || null;
};

export const clearAuthToken = () => {
  authToken = null;
};

// Attach JWT token synchronously to outgoing requests
API.interceptors.request.use(
  (config) => {
    // Attach authorization header when in-memory token exists
    if (authToken && !config.url?.includes('/auth/login') && !config.url?.includes('/auth/register')) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${authToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export { API_BASE_URL };
export default API;
