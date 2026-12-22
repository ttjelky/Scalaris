import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

let accessToken = null;

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token) {
  accessToken = token;
}

export function clearAccessToken() {
  accessToken = null;
}

let onAuthFailureCallback = null;

export function onAuthFailure(callback) {
  onAuthFailureCallback = callback;
}

// Endpoints that must be reachable without an (possibly stale/invalid)
// access token attached. Sending a bad Bearer token here makes DRF's
// authentication layer reject the request with 401 before it ever reaches
// the view logic, even if permission_classes = [AllowAny] is set there.
const PUBLIC_AUTH_PATHS = [
  '/users/login',
  '/users/register',
  '/users/login/refresh',
  '/users/password-reset',
  '/users/auth/discord',
  '/activities/online-count/',
];

function isPublicAuthCall(url) {
  if (!url) return false;
  return PUBLIC_AUTH_PATHS.some((path) => url.includes(path));
}

api.interceptors.request.use((config) => {
  if (accessToken && !isPublicAuthCall(config.url)) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise = null;

// Час закінчення access-токена (секунди з епохи) з його payload
function tokenExpiry(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp || 0;
  } catch {
    return 0;
  }
}

/**
 * Живий access-токен для WebSocket: якщо поточний закінчується протягом
 * 30 секунд (або його немає) — спершу оновлює через refresh-cookie.
 * Раніше сокет перепідключався з простроченим токеном і замовкав назавжди.
 */
export async function getFreshAccessToken() {
  const now = Date.now() / 1000;
  if (accessToken && tokenExpiry(accessToken) - now > 30) return accessToken;
  try {
    return await refreshAccessToken();
  } catch {
    return null;
  }
}

export async function tryRestoreSession() {
  try {
    await refreshAccessToken();
    return true;
  } catch {
    clearAccessToken();
    return false;
  }
}

/**
 * Refresh-токен одноразовий, а cookie спільна для всіх вкладок: якщо дві оновлять
 * її одночасно, друга прийде з уже використаним токеном і сесія зникне в обох.
 * Тому вкладки оновлюють по черзі (Web Locks); без підтримки — як раніше.
 */
function withRefreshLock(request) {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request('scalaris:refresh', request) : request();
}

function refreshAccessToken() {
  if (!refreshPromise) {
    // Separate axios instance for refresh without interceptors to avoid
    // infinite refresh loops while ensuring baseURL and credentials work.
    const refreshAxios = axios.create({
      baseURL: '/api',
      withCredentials: true,
    });

    refreshPromise = withRefreshLock(() => refreshAxios.post('/users/login/refresh/', {}))
      .then(({ data }) => {
        setAccessToken(data.access);
        return data.access;
      })
      .catch((error) => {
        clearAccessToken();
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    const isRefreshCall = config?.url?.includes('/login/refresh/');

    if (response?.status === 401 && !config._retry && !isRefreshCall && !isPublicAuthCall(config?.url)) {
      config._retry = true;
      try {
        const newAccess = await refreshAccessToken();
        config.headers.Authorization = `Bearer ${newAccess}`;
        return api(config);
      } catch (refreshError) {
        // сесія закінчилась — на вхід; а от збій мережі чи сервера не привід виходити
        if ([401, 403].includes(refreshError.response?.status)) onAuthFailureCallback?.();
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
