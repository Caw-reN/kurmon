export const SESSION_STORAGE_KEY = 'school_schedule_session_v1';

export function parseBrowserSession(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.role) return null;
    // Old bundles stored the bearer credential in this field.
    delete parsed.authToken;
    delete parsed.token;
    return parsed;
  } catch {
    return null;
  }
}

export function readSessionUser() {
  try {
    const session = parseBrowserSession(sessionStorage.getItem(SESSION_STORAGE_KEY) || localStorage.getItem(SESSION_STORAGE_KEY));
    return session?.sessionId ? session : null;
  } catch {
    return null;
  }
}

export function writeSessionUser(user) {
  try {
    const profile = parseBrowserSession(JSON.stringify(user));
    for (const storage of [sessionStorage, localStorage]) {
      if (profile?.sessionId) storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(profile));
      else storage.removeItem(SESSION_STORAGE_KEY);
    }
    window.dispatchEvent(new Event('session-updated'));
  } catch {
    // Storage can be unavailable in a private or embedded browser.
  }
}

export function clearBrowserSession(sessionId) {
  try {
    for (const storage of [sessionStorage, localStorage]) {
      const profile = parseBrowserSession(storage.getItem(SESSION_STORAGE_KEY));
      if (!profile?.sessionId || profile.sessionId === sessionId) storage.removeItem(SESSION_STORAGE_KEY);
    }
    window.dispatchEvent(new Event('session-updated'));
  } catch { /* Storage can be unavailable. */ }
}

export async function hydrateBrowserSession(pathname = window.location.pathname) {
  let cached;
  try {
    // Scrub both copies before any application requests or offline persistence run.
    for (const storage of [localStorage, sessionStorage]) {
      const raw = storage.getItem(SESSION_STORAGE_KEY);
      if (!raw) continue;
      const profile = parseBrowserSession(raw);
      if (profile) {
        cached = profile;
        const safe = JSON.stringify(profile);
        if (raw !== safe) storage.setItem(SESSION_STORAGE_KEY, safe);
      } else {
        storage.removeItem(SESSION_STORAGE_KEY);
      }
    }
  } catch { /* Continue with the server cookie. */ }

  const protectedEntry = /^\/(dashboard|student|pkl-teacher)(\/|$)/.test(pathname);
  if (!cached && !protectedEntry) return;
  try {
    const res = await fetch('/api/auth/session', {
      credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(4000),
    });
    if ([401, 403].includes(res.status)) {
      clearBrowserSession(cached?.sessionId);
      unsubscribeBrowserPush(null, false).catch(() => {});
      return;
    }
    if (!res.ok) return;
    const { user } = await res.json();
    if (!user?.sessionId || !user.role) return;
    const cachedAccount = cached?.username || cached?.code || cached?.nis || cached?.id;
    const sameLegacyAccount = cached && !cached.sessionId && cached.role === user.role &&
      (cachedAccount ? [user.username, user.code, user.nis, user.id].some(value => String(value) === String(cachedAccount)) : cached.role === 'admin');
    const sameSession = cached?.sessionId === user.sessionId || sameLegacyAccount;
    writeSessionUser({ ...(sameSession ? cached : {}), ...user });
  } catch {
    // Keep an existing clean profile for offline display. It cannot authorize API calls.
    if (cached?.sessionId && readSessionUser()?.sessionId === cached.sessionId) writeSessionUser(cached);
    else if (cached && !cached.sessionId) clearBrowserSession();
  }
}

async function unsubscribeBrowserPush(sessionId = null, notifyServer = false) {
  try {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.pushManager) return;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return;
    if (notifyServer && subscription.endpoint) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(3000),
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'X-Session-Id': sessionId } : {}),
        },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      }).catch(() => {});
    }
    await subscription.unsubscribe().catch(() => {});
  } catch {
    // Best-effort cleanup; never block logout or session sync
  }
}

export async function revokeBrowserSession(sessionId = readSessionUser()?.sessionId) {
  await unsubscribeBrowserPush(sessionId, true);
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    signal: AbortSignal.timeout(5000),
    headers: sessionId ? { 'X-Session-Id': sessionId } : {},
  });
  if (!response.ok && response.status !== 401) throw new Error('Sesi belum berhasil ditutup.');
}
