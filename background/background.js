const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const CACHE_KEY = 'cached_apps';
const CACHE_TIMESTAMP_KEY = 'cache_timestamp';
const CACHE_TTL_MS = 5 * 60 * 1000;

async function getConfig() {
  return new Promise(resolve => {
    chrome.storage.sync.get(['apiToken', 'accountId', 'teamDomain'], resolve);
  });
}

async function apiFetch(path, apiToken) {
  const res = await fetch(`${CF_API_BASE}${path}`, {
    headers: {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json'
    }
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.errors?.[0]?.message || `HTTP ${res.status}`);
  }
  return data;
}

async function fetchAllApps(apiToken, accountId) {
  let allApps = [];
  let page = 1;

  while (true) {
    const data = await apiFetch(
      `/accounts/${accountId}/access/apps?page=${page}&per_page=100`,
      apiToken
    );
    allApps = allApps.concat(data.result);
    if (data.result.length < 100) break;
    page++;
  }

  return allApps.filter(app =>
    app.app_launcher_visible !== false &&
    app.type !== 'app_launcher' &&
    app.type !== 'warp' &&
    app.type !== 'biso'
  );
}

async function refreshApps() {
  try {
    const { apiToken, accountId } = await getConfig();
    if (!apiToken || !accountId) return;

    const apps = await fetchAllApps(apiToken, accountId);

    await chrome.storage.local.set({
      [CACHE_KEY]: apps,
      [CACHE_TIMESTAMP_KEY]: Date.now()
    });

    chrome.action.setBadgeText({ text: apps.length > 0 ? String(apps.length) : '' });
    chrome.action.setBadgeBackgroundColor({ color: '#F48120' });
  } catch (err) {
    console.error('[CF Access] Refresh failed:', err.message);
  }
}

chrome.alarms.create('refresh-apps', { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === 'refresh-apps') refreshApps();
});

chrome.runtime.onInstalled.addListener(refreshApps);
chrome.runtime.onStartup.addListener(refreshApps);

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  switch (msg.type) {
    case 'GET_APPS':
      handleGetApps(msg.force).then(sendResponse);
      return true;
    case 'VALIDATE_TOKEN':
      handleValidateToken(msg.apiToken).then(sendResponse);
      return true;
    case 'GET_ACCOUNTS':
      handleGetAccounts(msg.apiToken).then(sendResponse);
      return true;
    case 'CLEAR_CACHE':
      chrome.storage.local.remove([CACHE_KEY, CACHE_TIMESTAMP_KEY], () => {
        sendResponse({ success: true });
      });
      return true;
  }
});

async function handleGetApps(force = false) {
  try {
    const stored = await new Promise(resolve => {
      chrome.storage.local.get([CACHE_KEY, CACHE_TIMESTAMP_KEY], resolve);
    });

    const isStale =
      !stored[CACHE_TIMESTAMP_KEY] ||
      Date.now() - stored[CACHE_TIMESTAMP_KEY] > CACHE_TTL_MS;

    if (!force && stored[CACHE_KEY] && !isStale) {
      return { success: true, apps: stored[CACHE_KEY], fromCache: true };
    }

    const { apiToken, accountId } = await getConfig();
    if (!apiToken || !accountId) {
      return { success: false, error: 'not_configured' };
    }

    const apps = await fetchAllApps(apiToken, accountId);

    await chrome.storage.local.set({
      [CACHE_KEY]: apps,
      [CACHE_TIMESTAMP_KEY]: Date.now()
    });

    chrome.action.setBadgeText({ text: apps.length > 0 ? String(apps.length) : '' });
    chrome.action.setBadgeBackgroundColor({ color: '#F48120' });

    return { success: true, apps };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function handleValidateToken(apiToken) {
  try {
    const data = await apiFetch('/user/tokens/verify', apiToken);
    return { success: data.success };
  } catch {
    return { success: false };
  }
}

async function handleGetAccounts(apiToken) {
  try {
    const data = await apiFetch('/accounts?per_page=100', apiToken);
    return {
      success: true,
      accounts: data.result.map(a => ({ id: a.id, name: a.name }))
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}
