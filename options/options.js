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

async function loadSaved() {
  const config = await new Promise(resolve => {
    chrome.storage.sync.get(['apiToken', 'accountId', 'teamDomain'], resolve);
  });

  if (config.apiToken) {
    $('api-token').value = config.apiToken;
    await loadAccounts(config.apiToken, config.accountId);
  }

  if (config.teamDomain) {
    $('team-domain').value = config.teamDomain;
  }
}

async function loadAccounts(apiToken, selectedId) {
  const select = $('account-select');
  select.disabled = true;
  select.innerHTML = '<option value="">Loading accounts…</option>';

  const result = await chrome.runtime.sendMessage({ type: 'GET_ACCOUNTS', apiToken });

  if (!result.success || !result.accounts?.length) {
    select.innerHTML = '<option value="">No accounts found</option>';
    return;
  }

  select.innerHTML = '';
  result.accounts.forEach(acc => {
    const opt = document.createElement('option');
    opt.value = acc.id;
    opt.textContent = acc.name;
    if (acc.id === selectedId) opt.selected = true;
    select.appendChild(opt);
  });

  if (!selectedId && result.accounts.length === 1) {
    select.value = result.accounts[0].id;
  }

  select.disabled = false;
  $('save-btn').disabled = false;
}

$('toggle-token').addEventListener('click', () => {
  const input = $('api-token');
  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  $('toggle-token').textContent = isPassword ? 'Hide' : 'Show';
});

$('verify-btn').addEventListener('click', async () => {
  const apiToken = $('api-token').value.trim();
  const statusEl = $('api-status');

  if (!apiToken) {
    setStatus(statusEl, 'error', 'Please enter an API token first.');
    return;
  }

  setStatus(statusEl, 'info', 'Verifying token…');
  $('verify-btn').disabled = true;

  const result = await chrome.runtime.sendMessage({ type: 'VALIDATE_TOKEN', apiToken });

  $('verify-btn').disabled = false;

  if (!result.success) {
    setStatus(statusEl, 'error', 'Invalid API token. Check that it has <strong>Access: Apps and Policies → Read</strong> permission.');
    return;
  }

  setStatus(statusEl, 'success', 'Token verified! Loading your accounts…');
  await loadAccounts(apiToken, null);
  setStatus(statusEl, 'success', 'Token verified successfully.');
});

$('save-btn').addEventListener('click', async () => {
  const apiToken = $('api-token').value.trim();
  const accountId = $('account-select').value;
  const teamDomain = $('team-domain').value.trim().replace(/\.cloudflareaccess\.com\/?$/, '');
  const statusEl = $('api-status');

  if (!apiToken || !accountId) {
    setStatus(statusEl, 'error', 'Please enter and verify your API token, then select an account.');
    return;
  }

  $('save-btn').disabled = true;
  setStatus(statusEl, 'info', 'Saving…');

  await new Promise(resolve => {
    chrome.storage.sync.set({ apiToken, accountId, teamDomain }, resolve);
  });

  await new Promise(resolve => {
    chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' }, resolve);
  });

  $('save-btn').disabled = false;
  setStatus(statusEl, 'success', 'Settings saved! Your apps will appear in the popup.');
});

$('clear-cache-btn').addEventListener('click', async () => {
  const statusEl = $('danger-status');
  setStatus(statusEl, 'info', 'Clearing cache…');
  await new Promise(resolve => chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' }, resolve));
  setStatus(statusEl, 'success', 'App cache cleared. Next popup open will refetch apps.');
  setTimeout(() => clearStatus(statusEl), 3000);
});

$('disconnect-btn').addEventListener('click', async () => {
  if (!confirm('This will remove your API token and account from the extension. Continue?')) return;

  const statusEl = $('danger-status');
  await new Promise(resolve => {
    chrome.storage.sync.remove(['apiToken', 'accountId', 'teamDomain'], resolve);
  });
  await new Promise(resolve => chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' }, resolve));

  $('api-token').value = '';
  $('team-domain').value = '';
  $('account-select').innerHTML = '<option value="">— Enter API token first, then click Verify —</option>';
  $('account-select').disabled = true;
  $('save-btn').disabled = true;
  chrome.action.setBadgeText({ text: '' });

  setStatus(statusEl, 'success', 'Account disconnected.');
  clearStatus($('api-status'));
  setTimeout(() => clearStatus(statusEl), 3000);
});

loadSaved();
