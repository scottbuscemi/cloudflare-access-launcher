const RECENT_APPS_KEY = 'recent_apps';
const MAX_RECENT = 6;

const PALETTE = [
  '#4f46e5', '#0ea5e9', '#10b981', '#f59e0b',
  '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4',
  '#84cc16', '#f97316'
];

function colorForName(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

function initials(name) {
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0].substring(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function appUrl(app) {
  const domain = app.domain || '';
  if (domain.startsWith('http')) return domain;
  return `https://${domain}`;
}

function openApp(app) {
  chrome.tabs.create({ url: appUrl(app) });
  saveRecentApp(app);
  window.close();
}

async function getRecentApps() {
  return new Promise(resolve => {
    chrome.storage.local.get([RECENT_APPS_KEY], data => {
      resolve(data[RECENT_APPS_KEY] || []);
    });
  });
}

function saveRecentApp(app) {
  getRecentApps().then(recent => {
    const filtered = recent.filter(r => r.id !== app.id);
    const updated = [{ id: app.id, name: app.name, domain: app.domain, logo_url: app.logo_url }, ...filtered].slice(0, MAX_RECENT);
    chrome.storage.local.set({ [RECENT_APPS_KEY]: updated });
  });
}

function makeAppIcon(app, size = 40) {
  const wrap = document.createElement('div');
  wrap.className = 'app-icon';
  wrap.style.width = size + 'px';
  wrap.style.height = size + 'px';

  if (app.logo_url) {
    const img = document.createElement('img');
    img.src = app.logo_url;
    img.alt = app.name;
    img.onerror = () => {
      wrap.innerHTML = '';
      const fb = makeFallbackIcon(app, size);
      wrap.appendChild(fb);
    };
    wrap.appendChild(img);
  } else {
    wrap.appendChild(makeFallbackIcon(app, size));
  }
  return wrap;
}

function makeFallbackIcon(app, size) {
  const div = document.createElement('div');
  div.className = 'app-icon-fallback';
  div.style.fontSize = Math.floor(size * 0.38) + 'px';
  div.style.background = colorForName(app.name);
  div.textContent = initials(app.name);
  return div;
}

function renderAppTile(app) {
  const tile = document.createElement('div');
  tile.className = 'app-tile';
  tile.title = `${app.name}\n${app.domain}`;

  const icon = makeAppIcon(app, 40);
  const nameEl = document.createElement('div');
  nameEl.className = 'app-name';
  nameEl.textContent = app.name;

  tile.appendChild(icon);
  tile.appendChild(nameEl);
  tile.addEventListener('click', () => openApp(app));
  return tile;
}

function renderAppListItem(app) {
  const item = document.createElement('div');
  item.className = 'app-list-item';

  const icon = makeAppIcon(app, 32);
  icon.className = 'app-list-icon';

  const info = document.createElement('div');
  info.className = 'app-list-info';

  const name = document.createElement('div');
  name.className = 'app-list-name';
  name.textContent = app.name;

  const domain = document.createElement('div');
  domain.className = 'app-list-domain';
  domain.textContent = app.domain;

  info.appendChild(name);
  info.appendChild(domain);

  const arrow = document.createElement('div');
  arrow.className = 'app-list-arrow';
  arrow.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>`;

  item.appendChild(icon);
  item.appendChild(info);
  item.appendChild(arrow);
  item.addEventListener('click', () => openApp(app));
  return item;
}

function renderApps(apps, recentApps, query) {
  const scroll = document.getElementById('app-scroll');
  scroll.innerHTML = '';

  if (query) {
    const q = query.toLowerCase();
    const filtered = apps.filter(a =>
      a.name.toLowerCase().includes(q) ||
      (a.domain || '').toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      scroll.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🔍</div>
          <div class="empty-title">No apps found</div>
          <div class="empty-msg">No apps match "<strong>${escapeHtml(query)}</strong>"</div>
        </div>`;
      return;
    }

    const list = document.createElement('div');
    list.className = 'app-list';
    filtered.forEach(app => list.appendChild(renderAppListItem(app)));
    scroll.appendChild(list);
    return;
  }

  const recentIds = new Set(recentApps.map(r => r.id));
  const recentFull = recentApps.map(r => apps.find(a => a.id === r.id)).filter(Boolean);
  const allOthers = apps.filter(a => !recentIds.has(a.id));

  if (recentFull.length > 0) {
    const label = document.createElement('div');
    label.className = 'section-label';
    label.textContent = 'Recently Used';
    scroll.appendChild(label);

    const grid = document.createElement('div');
    grid.className = 'app-grid';
    recentFull.forEach(app => grid.appendChild(renderAppTile(app)));
    scroll.appendChild(grid);
  }

  if (allOthers.length > 0) {
    const label = document.createElement('div');
    label.className = 'section-label';
    label.textContent = recentFull.length > 0 ? `All Apps` : 'Apps';

    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = allOthers.length;
    label.appendChild(badge);

    scroll.appendChild(label);

    const grid = document.createElement('div');
    grid.className = 'app-grid';
    allOthers.forEach(app => grid.appendChild(renderAppTile(app)));
    scroll.appendChild(grid);
  }

  if (apps.length === 0) {
    scroll.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📭</div>
        <div class="empty-title">No apps configured</div>
        <div class="empty-msg">Add Access applications in the Cloudflare Zero Trust dashboard, then make sure they're set to appear in the App Launcher.</div>
      </div>`;
  }
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function showScreen(id) {
  ['setup-screen', 'loading-screen', 'error-screen', 'main-screen'].forEach(s => {
    document.getElementById(s).classList.toggle('hidden', s !== id);
  });
}

function showError(msg) {
  document.getElementById('error-msg-text').textContent = msg;
  showScreen('error-screen');
}

async function loadApps(force = false) {
  showScreen('loading-screen');

  const result = await chrome.runtime.sendMessage({ type: 'GET_APPS', force });

  if (!result.success) {
    if (result.error === 'not_configured') {
      showScreen('setup-screen');
    } else {
      showError(result.error || 'Failed to connect to the Cloudflare API.');
    }
    return;
  }

  showScreen('main-screen');

  const recentApps = await getRecentApps();
  renderApps(result.apps, recentApps, '');

  const searchInput = document.getElementById('search-input');
  searchInput.addEventListener('input', () => {
    renderApps(result.apps, recentApps, searchInput.value.trim());
  });

  const refreshBtn = document.getElementById('refresh-btn');
  refreshBtn.addEventListener('click', () => {
    refreshBtn.classList.add('spinning');
    chrome.runtime.sendMessage({ type: 'GET_APPS', force: true }, res => {
      refreshBtn.classList.remove('spinning');
      if (res.success) {
        renderApps(res.apps, recentApps, searchInput.value.trim());
      }
    });
  });
}

async function init() {
  const config = await new Promise(resolve => {
    chrome.storage.sync.get(['apiToken', 'accountId', 'teamDomain'], resolve);
  });

  if (!config.apiToken || !config.accountId) {
    showScreen('setup-screen');

    document.getElementById('setup-open-options').addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
    return;
  }

  const teamDomain = config.teamDomain || '';
  if (teamDomain) {
    const launcherLink = document.getElementById('launcher-link');
    launcherLink.href = `https://${teamDomain}.cloudflareaccess.com`;
    launcherLink.addEventListener('click', e => {
      e.preventDefault();
      chrome.tabs.create({ url: launcherLink.href });
      window.close();
    });
  }

  document.getElementById('settings-btn').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  document.getElementById('error-retry').addEventListener('click', () => loadApps(true));
  document.getElementById('error-open-options').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  await loadApps();
}

document.addEventListener('DOMContentLoaded', init);
