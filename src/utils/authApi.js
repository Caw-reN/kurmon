

const AUTH_API_BASE = "/api/auth";

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

const requestJson = async (path, options = {}, retries = 2) => {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(`${AUTH_API_BASE}${path}`, {
        credentials: "same-origin",
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {}),
        },
      });
      const text = await response.text();
      let data = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { error: text };
        }
      }
      if (!response.ok) {
        const error = new Error(data?.error || data?.message || "Autentikasi server gagal.");
        error.status = response.status;
        error.data = data;
        throw error;
      }
      return data;
    } catch (err) {
      lastError = err;
      // Only retry on network errors (Failed to fetch), not on HTTP errors
      const isNetworkError = err instanceof TypeError && err.message === "Failed to fetch";
      if (!isNetworkError || attempt >= retries) break;
      // Wait before retry: 600ms, 1200ms, ...
      await sleep(600 * (attempt + 1));
    }
  }
  throw lastError;
};

export const pingAuthServer = async () => requestJson("/ping", {}, 0);
const authHeaders = (authToken) => authToken ? { Authorization: `Bearer ${authToken}` } : {};

export const loginViaServer = async ({ username, password }) => requestJson("/login", {
  method: "POST",
  body: JSON.stringify({ username, password }),
}, 2);

export const changePasswordViaServer = async ({ oldPassword, newPassword, authToken }) => {
  const result = await requestJson('/change-password', {
    method: 'POST',
    headers: authHeaders(authToken),
    body: JSON.stringify({ oldPassword, newPassword }),
  }, 0);
  if (!result.ok) throw new Error(result.message || result.error || 'Gagal mengubah kata sandi.');
  return result;
};

export const resetUserPasswordViaServer = async ({ userId, category, newPassword, authToken }) => {
  const result = await requestJson('/reset-user-password', {
    method: 'POST',
    headers: authHeaders(authToken),
    body: JSON.stringify({ userId, category, newPassword, resetToDefault: false, temporary: true }),
  }, 0);
  if (!result.ok) throw new Error(result.error || result.message || 'Gagal mereset kata sandi.');
  return result;
};

export const createTemporaryPassword = () => {
  if (!globalThis.crypto?.getRandomValues) throw new Error('Pembuat sandi aman memerlukan HTTPS atau localhost.');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const values = new Uint32Array(16);
  globalThis.crypto.getRandomValues(values);
  return Array.from(values, value => alphabet[value % alphabet.length]).join('');
};

export const syncAuthSnapshot = async ({ adminUser, teachers, staffs, authToken }) => requestJson("/sync", {
  method: "POST",
  headers: authHeaders(authToken),
  body: JSON.stringify({ adminUser, teachers, staffs }),
}, 1);
