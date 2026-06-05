const RECENT_KEY = 'recent_apps';
const MAX_RECENT = 6;

const PALETTE = [
  '#4f46e5','#0ea5e9','#10b981','#f59e0b',
  '#ef4444','#8b5cf6','#ec4899','#06b6d4','#84cc16','#f97316'
];

// ── Colour helpers ────────────────────────────────────────────────────────────

function colorFor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return PALETTE[Math.abs(h) % PALETTE.length];
}

function initials(name) {
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0].substring(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

// ── App open / recent tracking ────────────────────────────────────────────────

function openApp(app) {
  chrome.tabs.create({ url: app.url || `https://${app.domain}` });
  saveRecent(app);
  window.close();
}

async function getRecent() {
  return new Promise(resolve =>
    chrome.storage.local.get([RECENT_KEY], d => resolve(d[RECENT_KEY] || []))
  );
}

function saveRecent(app) {
  getRecent().then(recent => {
    const slim = { id: app.id, name: app.name, domain: app.domain, logo_url: app.logo_url, url: app.url };
    const updated = [slim, ...recent.filter(r => r.id !== app.id)].slice(0, MAX_RECENT);
    chrome.storage.local.set({ [RECENT_KEY]: updated });
  });
}

// ── Icon rendering ────────────────────────────────────────────────────────────

function makeIcon(app, size = 40) {
  const wrap = document.createElement('div');
  wrap.className = 'app-icon';
  wrap.style.cssText = `width:${size}px;height:${size}px`;

  if (app.logo_url) {
    const img = document.createElement('img');
    img.src = app.logo_url;
    img.alt = app.name;
    img.onerror = () => { wrap.innerHTML = ''; wrap.appendChild(fallbackIcon(app, size)); };
    wrap.appendChild(img);
  } else {
    wrap.appendChild(fallbackIcon(app, size));
  }
  return wrap;
}

function fallbackIcon(app, size) {
  const div = document.createElement('div');
  div.className = 'app-icon-fallback';
  div.style.cssText = `font-size:${Math.floor(size * 0.38)}px;background:${colorFor(app.name)}`;
  div.textContent = initials(app.name);
  return div;
}

// ── App tile (grid view) ──────────────────────────────────────────────────────

function renderTile(app) {
  const tile = document.createElement('div');
  tile.className = 'app-tile';
  tile.title = `${app.name}\n${app.domain}`;
  tile.appendChild(makeIcon(app, 40));
  const name = document.createElement('div');
  name.className = 'app-name';
  name.textContent = app.name;
  tile.appendChild(name);
  tile.addEventListener('click', () => openApp(app));
  return tile;
}

// ── App row (search/list view) ────────────────────────────────────────────────

function renderRow(app) {
  const row = document.createElement('div');
  row.className = 'app-list-item';

  const icon = makeIcon(app, 32);
  icon.className = 'app-list-icon';

  const info = document.createElement('div');
  info.className = 'app-list-info';
  info.innerHTML = `
    <div class="app-list-name">${escHtml(app.name)}</div>
    <div class="app-list-domain">${escHtml(app.domain)}</div>`;

  const arrow = document.createElement('div');
  arrow.className = 'app-list-arrow';
  arrow.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>`;

  row.appendChild(icon);
  row.appendChild(info);
  row.appendChild(arrow);
  row.addEventListener('click', () => openApp(app));
  return row;
}

// ── Render full app list ──────────────────────────────────────────────────────

async function renderApps(apps, query) {
  const scroll = document.getElementById('app-scroll');
  scroll.innerHTML = '';

  if (query) {
    const q = query.toLowerCase();
    const filtered = apps.filter(a =>
      a.name.toLowerCase().includes(q) || (a.domain || '').toLowerCase().includes(q)
    );
    if (filtered.length === 0) {
      scroll.innerHTML = `<div class="empty-state">
        <div class="empty-icon">🔍</div>
        <div class="empty-title">No results</div>
        <div class="empty-msg">No apps match "<strong>${escHtml(query)}</strong>"</div>
      </div>`;
      return;
    }
    const list = document.createElement('div');
    list.className = 'app-list';
    filtered.forEach(a => list.appendChild(renderRow(a)));
    scroll.appendChild(list);
    return;
  }

  const recent = await getRecent();
  const recentIds = new Set(recent.map(r => r.id));
  const recentFull = recent.map(r => apps.find(a => a.id === r.id)).filter(Boolean);
  const rest = apps.filter(a => !recentIds.has(a.id));

  if (recentFull.length > 0) {
    scroll.appendChild(sectionLabel('Recently Used'));
    const grid = document.createElement('div');
    grid.className = 'app-grid';
    recentFull.forEach(a => grid.appendChild(renderTile(a)));
    scroll.appendChild(grid);
  }

  if (rest.length > 0) {
    const label = sectionLabel(recentFull.length ? 'All Apps' : 'Apps');
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = rest.length;
    label.appendChild(badge);
    scroll.appendChild(label);

    const grid = document.createElement('div');
    grid.className = 'app-grid';
    rest.forEach(a => grid.appendChild(renderTile(a)));
    scroll.appendChild(grid);
  }

  if (apps.length === 0) {
    scroll.innerHTML = `<div class="empty-state">
      <div class="empty-icon">📭</div>
      <div class="empty-title">No apps found</div>
      <div class="empty-msg">No apps appeared on your App Launcher page. Make sure applications are set to show in the App Launcher in your Zero Trust dashboard.</div>
    </div>`;
  }
}

function sectionLabel(text) {
  const el = document.createElement('div');
  el.className = 'section-label';
  el.textContent = text;
  return el;
}

// ── Screen switching ──────────────────────────────────────────────────────────

function show(id) {
  ['setup-screen', 'syncing-screen', 'main-screen'].forEach(s =>
    document.getElementById(s).classList.toggle('hidden', s !== id)
  );
}

// ── Sync (open App Launcher tab) ──────────────────────────────────────────────

async function startSync(teamDomain) {
  show('syncing-screen');
  await chrome.runtime.sendMessage({ type: 'SYNC', teamDomain });
}

// ── Init ──────────────────────────────────────────────────────────────────────

async function init() {
  const state = await chrome.runtime.sendMessage({ type: 'GET_STATE' });

  // ── No team domain configured → setup screen ──
  if (!state.teamDomain) {
    show('setup-screen');

    const input = document.getElementById('setup-team-input');
    const btn = document.getElementById('setup-connect-btn');

    btn.addEventListener('click', async () => {
      const domain = input.value.trim().replace(/\.cloudflareaccess\.com\/?$/, '');
      if (!domain) { input.focus(); return; }
      await chrome.runtime.sendMessage({ type: 'SAVE_TEAM', teamDomain: domain });
      await startSync(domain);
    });

    input.addEventListener('keydown', e => { if (e.key === 'Enter') btn.click(); });
    return;
  }

  // ── Have a team domain but no apps yet → go straight to sync ──
  if (state.apps.length === 0 && !state.identity) {
    await startSync(state.teamDomain);
    return;
  }

  // ── Show main screen ──────────────────────────────────────────
  show('main-screen');

  // Identity bar
  if (state.identity?.email) {
    const bar = document.getElementById('identity-bar');
    bar.classList.remove('hidden');
    const name = document.getElementById('identity-name');
    const email = document.getElementById('identity-email');
    if (state.identity.name) {
      name.textContent = state.identity.name;
      email.textContent = state.identity.email;
    } else {
      name.textContent = state.identity.email;
    }
  }

  // App Launcher footer link
  const launcherLink = document.getElementById('launcher-link');
  launcherLink.href = `https://${state.teamDomain}.cloudflareaccess.com`;
  launcherLink.addEventListener('click', e => {
    e.preventDefault();
    chrome.tabs.create({ url: launcherLink.href });
    window.close();
  });

  // Stale notice
  if (state.stale && state.apps.length > 0) {
    const notice = document.createElement('div');
    notice.className = 'stale-notice';
    notice.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> App list may be out of date`;
    document.getElementById('app-scroll').before(notice);
  }

  // Render apps
  await renderApps(state.apps, '');

  // Search
  const searchInput = document.getElementById('search-input');
  searchInput.addEventListener('input', () =>
    renderApps(state.apps, searchInput.value.trim())
  );

  // Refresh button
  const refreshBtn = document.getElementById('refresh-btn');
  refreshBtn.addEventListener('click', () => startSync(state.teamDomain));

  // Settings button
  document.getElementById('settings-btn').addEventListener('click', () =>
    chrome.runtime.openOptionsPage()
  );

  // Cancel sync (from syncing screen, but main is shown now, so this is a no-op safety net)
  document.getElementById('syncing-cancel-btn')?.addEventListener('click', () => show('main-screen'));

  // Listen for background update (user finished logging in)
  chrome.runtime.onMessage.addListener(async msg => {
    if (msg.type !== 'APPS_READY') return;
    show('main-screen');

    if (msg.identity?.email) {
      const bar = document.getElementById('identity-bar');
      bar.classList.remove('hidden');
      document.getElementById('identity-name').textContent = msg.identity.name || msg.identity.email;
      document.getElementById('identity-email').textContent = msg.identity.name ? msg.identity.email : '';
    }

    launcherLink.href = `https://${state.teamDomain}.cloudflareaccess.com`;
    await renderApps(msg.apps, searchInput.value.trim());
    refreshBtn.classList.remove('spinning');
  });
}

// Also handle the case where popup was on syncing screen when apps arrive
chrome.runtime.onMessage.addListener(async msg => {
  if (msg.type !== 'APPS_READY') return;
  const isSyncing = !document.getElementById('syncing-screen').classList.contains('hidden');
  if (!isSyncing) return;

  const state = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
  show('main-screen');

  if (msg.identity?.email) {
    const bar = document.getElementById('identity-bar');
    bar.classList.remove('hidden');
    document.getElementById('identity-name').textContent = msg.identity.name || msg.identity.email;
    document.getElementById('identity-email').textContent = msg.identity.name ? msg.identity.email : '';
  }

  const launcherLink = document.getElementById('launcher-link');
  if (state.teamDomain) {
    launcherLink.href = `https://${state.teamDomain}.cloudflareaccess.com`;
    launcherLink.addEventListener('click', e => {
      e.preventDefault();
      chrome.tabs.create({ url: launcherLink.href });
      window.close();
    });
  }

  document.getElementById('settings-btn').addEventListener('click', () =>
    chrome.runtime.openOptionsPage()
  );

  const searchInput = document.getElementById('search-input');
  await renderApps(msg.apps, '');
  searchInput.addEventListener('input', () =>
    renderApps(msg.apps, searchInput.value.trim())
  );
});

// ── Cancel from syncing screen ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('syncing-cancel-btn').addEventListener('click', async () => {
    const state = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
    if (state.apps.length > 0) {
      show('main-screen');
    } else {
      show('setup-screen');
    }
  });

  init();
});

// ── Util ──────────────────────────────────────────────────────────────────────
function escHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
