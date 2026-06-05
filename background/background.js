// Background service worker.
// Owns all state: team domain config, cached apps, identity, sync tab.

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

// syncTabId is stored in chrome.storage.session so it survives service worker
// restarts (MV3 workers are killed after ~30s of inactivity).
async function getSyncTabId() {
  const { syncTabId } = await storeGet('session', ['syncTabId']);
  return syncTabId ?? null;
}
async function setSyncTabId(id) {
  await chrome.storage.session.set({ syncTabId: id });
}
async function clearSyncTabId() {
  await chrome.storage.session.remove('syncTabId');
}

// ── Message router ────────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg.type) {
    case 'APPS_FOUND':
      onAppsFound(msg.apps, msg.identity, sender.tab?.id);
      sendResponse({ ok: true });
      return;

    case 'GET_STATE':
      getState().then(sendResponse);
      return true;

    case 'SYNC':
      startSync(msg.teamDomain).then(sendResponse);
      return true;

    case 'SAVE_TEAM':
      chrome.storage.sync.set({ teamDomain: msg.teamDomain }, () => sendResponse({ ok: true }));
      return true;

    case 'CLEAR':
      clearAll(sendResponse);
      return true;
  }
});

// ── App Launcher tab closed by user before content script fired ───────────────
chrome.tabs.onRemoved.addListener(async tabId => {
  const syncTabId = await getSyncTabId();
  if (tabId === syncTabId) clearSyncTabId();
});

// ── Passive refresh: content script fires whenever user visits App Launcher ───
async function onAppsFound(apps, identity, fromTabId) {
  const prev = await storedApps();
  if (apps.length === 0 && prev.length > 0) {
    console.log('[CF Launcher BG] Content script found 0 apps; keeping existing cache');
  } else {
    await chrome.storage.local.set({ apps, identity, lastSync: Date.now() });
    console.log('[CF Launcher BG] Cached', apps.length, 'apps');
  }

  // Close the tab if we opened it
  const syncTabId = await getSyncTabId();
  if (fromTabId != null && fromTabId === syncTabId) {
    chrome.tabs.remove(fromTabId).catch(() => {});
    await clearSyncTabId();
  }

  // Update badge
  const count = apps.length || prev.length;
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#F48120' });

  // Notify popup if open
  const toSend = apps.length > 0 ? apps : prev;
  chrome.runtime.sendMessage({ type: 'APPS_READY', apps: toSend, identity }).catch(() => {});
}

// ── Open the App Launcher tab ─────────────────────────────────────────────────
async function startSync(teamDomain) {
  const url = `https://${teamDomain}.cloudflareaccess.com/`;
  const existingId = await getSyncTabId();

  if (existingId != null) {
    try {
      await chrome.tabs.update(existingId, { active: true, url });
      return { ok: true };
    } catch {
      await clearSyncTabId();
    }
  }

  const tab = await chrome.tabs.create({ url, active: true });
  await setSyncTabId(tab.id);
  return { ok: true };
}

// ── State ─────────────────────────────────────────────────────────────────────
async function getState() {
  const [local, sync] = await Promise.all([
    storeGet('local', ['apps', 'identity', 'lastSync']),
    storeGet('sync', ['teamDomain']),
  ]);

  const stale = !local.lastSync || Date.now() - local.lastSync > CACHE_TTL_MS;

  return {
    teamDomain: sync.teamDomain || null,
    apps: local.apps || [],
    identity: local.identity || null,
    lastSync: local.lastSync || null,
    stale,
  };
}

async function storedApps() {
  const { apps } = await storeGet('local', ['apps']);
  return apps || [];
}

function clearAll(sendResponse) {
  Promise.all([
    chrome.storage.local.clear(),
    chrome.storage.sync.clear(),
    chrome.storage.session.clear(),
  ]).then(() => {
    chrome.action.setBadgeText({ text: '' });
    sendResponse({ ok: true });
  });
}

// ── Alarms: passive badge refresh ────────────────────────────────────────────
chrome.alarms.create('badge-refresh', { periodInMinutes: 30 });
chrome.alarms.onAlarm.addListener(async alarm => {
  if (alarm.name !== 'badge-refresh') return;
  const { apps } = await storeGet('local', ['apps']);
  const count = (apps || []).length;
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#F48120' });
});

// ── Util ──────────────────────────────────────────────────────────────────────
function storeGet(area, keys) {
  return new Promise(resolve => chrome.storage[area].get(keys, resolve));
}
