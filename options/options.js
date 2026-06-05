const $ = id => document.getElementById(id);

function setStatus(el, type, html) {
  el.className = `status visible ${type}`;
  el.innerHTML = type === 'info'
    ? `<span class="loader-sm"></span> ${html}`
    : `<span>${type === 'success' ? '✓' : '✕'}</span> ${html}`;
}

function clearStatus(el) {
  el.className = 'status';
  el.innerHTML = '';
}

async function loadState() {
  const state = await chrome.runtime.sendMessage({ type: 'GET_STATE' });

  if (state.teamDomain) {
    $('team-domain').value = state.teamDomain;

    $('connected-state').classList.remove('hidden');
    $('connected-domain-text').textContent = `${state.teamDomain}.cloudflareaccess.com`;

    if (state.identity?.email) {
      const row = $('identity-row');
      row.innerHTML = `
        <div class="identity-pill">
          <span class="identity-dot-sm"></span>
          <span>${state.identity.name ? `${state.identity.name} &mdash; ` : ''}${state.identity.email}</span>
          ${state.lastSync ? `<span class="sync-time">synced ${timeAgo(state.lastSync)}</span>` : ''}
        </div>`;
    }
  }
}

$('save-domain-btn').addEventListener('click', async () => {
  const domain = $('team-domain').value.trim().replace(/\.cloudflareaccess\.com\/?$/, '');
  const statusEl = $('conn-status');
  if (!domain) { setStatus(statusEl, 'error', 'Enter a team domain first.'); return; }
  await chrome.runtime.sendMessage({ type: 'SAVE_TEAM', teamDomain: domain });
  setStatus(statusEl, 'success', 'Domain saved.');
  setTimeout(() => clearStatus(statusEl), 3000);
});

$('sync-btn').addEventListener('click', async () => {
  const domain = $('team-domain').value.trim().replace(/\.cloudflareaccess\.com\/?$/, '');
  const statusEl = $('conn-status');
  if (!domain) { setStatus(statusEl, 'error', 'Enter a team domain first.'); return; }
  await chrome.runtime.sendMessage({ type: 'SAVE_TEAM', teamDomain: domain });
  await chrome.runtime.sendMessage({ type: 'SYNC', teamDomain: domain });
  setStatus(statusEl, 'info', 'App Launcher opened in a new tab. Sign in to sync your apps.');

  chrome.runtime.onMessage.addListener(function handler(msg) {
    if (msg.type !== 'APPS_READY') return;
    chrome.runtime.onMessage.removeListener(handler);
    setStatus(statusEl, 'success', `Synced ${msg.apps.length} app${msg.apps.length === 1 ? '' : 's'}.`);
    setTimeout(() => loadState(), 500);
  });
});

$('disconnect-btn').addEventListener('click', async () => {
  if (!confirm('This will remove all stored data including your team domain and cached apps. Continue?')) return;
  await chrome.runtime.sendMessage({ type: 'CLEAR' });
  $('team-domain').value = '';
  $('connected-state').classList.add('hidden');
  clearStatus($('conn-status'));
  setStatus($('danger-status'), 'success', 'Disconnected.');
  setTimeout(() => clearStatus($('danger-status')), 3000);
});

function timeAgo(ts) {
  const mins = Math.floor((Date.now() - ts) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

loadState();
