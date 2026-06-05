// Runs on every *.cloudflareaccess.com page.
// Collects the authenticated user's identity and visible app tiles,
// then forwards them to the background service worker.

(async function () {
  if (window.__cfLauncherInjected) return;
  window.__cfLauncherInjected = true;

  // ── 1. Confirm the user is authenticated ──────────────────────────────────
  let identity = null;
  try {
    const res = await fetch('/cdn-cgi/access/get-identity', { credentials: 'include' });
    if (res.ok) identity = await res.json();
  } catch {}

  if (!identity?.email) {
    console.log('[CF Launcher] Not authenticated — skipping scrape');
    return;
  }

  console.log('[CF Launcher] Authenticated as', identity.email);

  // ── 2. Collect apps, retrying until the React grid renders ───────────────
  async function tryCollect() {
    const apps = scrapeApps();
    console.log('[CF Launcher] scrapeApps() found', apps.length, 'apps:', apps.map(a => a.name));
    if (apps.length === 0) return false;

    chrome.runtime.sendMessage({
      type: 'APPS_FOUND',
      apps,
      identity: { name: identity.name || '', email: identity.email },
    });
    console.log('[CF Launcher] Sent APPS_FOUND to background');
    return true;
  }

  if (await tryCollect()) return;

  // Wait for React hydration (usually < 500 ms)
  await delay(600);
  if (await tryCollect()) return;

  // Fall back to a MutationObserver for slow connections
  const observer = new MutationObserver(async () => {
    if (await tryCollect()) observer.disconnect();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => observer.disconnect(), 20_000);
})();

// ── Helpers ──────────────────────────────────────────────────────────────────

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function scrapeApps() {
  const teamHost = location.hostname; // e.g. "acme.cloudflareaccess.com"
  const seen = new Map();             // keyed by resolved hostname

  // Prefer the <main> area to avoid nav/footer links
  const root = document.querySelector('main, [role="main"]') || document.body;

  root.querySelectorAll('a[href]').forEach(link => {
    try {
      // Only process links that contain a .text div — that's the app tile structure.
      // Footer/nav/utility links don't have this, so this single check replaces
      // most of the heuristic filtering we were doing before.
      const textEl = link.querySelector('div.text');
      if (!textEl) return;

      const name = textEl.textContent.trim();
      if (!name) return;

      let url = new URL(link.href);

      // Resolve Access redirect URLs to the real destination
      if (url.hostname.endsWith('cloudflareaccess.com')) {
        const dest =
          url.searchParams.get('destination') ||
          url.searchParams.get('redirect_uri') ||
          url.searchParams.get('url');
        if (!dest) return;
        url = new URL(dest);
      }

      if (url.protocol !== 'https:') return;
      if (url.hostname === teamHost) return;
      if (url.hostname.endsWith('cloudflareaccess.com')) return;
      if (seen.has(url.hostname)) return;

      const imgEl = link.querySelector('img:not([aria-hidden="true"])');
      const logoUrl =
        imgEl?.src && !imgEl.src.startsWith('data:') ? imgEl.src : null;

      seen.set(url.hostname, {
        id: url.hostname,
        name,
        domain: url.hostname + (url.port ? `:${url.port}` : '') + url.pathname.replace(/\/$/, ''),
        logo_url: logoUrl,
        url: url.href,
      });
    } catch {}
  });

  return [...seen.values()];
}
