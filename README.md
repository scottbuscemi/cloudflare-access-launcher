# Cloudflare Access Launcher

A Google Chrome extension that lets you browse and launch all your [Cloudflare Access](https://www.cloudflare.com/products/zero-trust/access/)-protected applications directly from the browser toolbar — similar to the Okta Browser Plugin, but built for Cloudflare Zero Trust.

![Extension popup showing app grid](screenshots/popup-apps.png)

---

## Features

- **App grid** — Browse all your Access-protected apps in one place, with logos and names
- **Smart search** — Filter apps instantly as you type
- **Recently used** — Quick access to your most recent apps at the top
- **One-click launch** — Opens apps in a new tab; Cloudflare Access handles SSO automatically
- **App count badge** — See how many apps you have right on the toolbar icon
- **Direct App Launcher link** — Jump straight to your `*.cloudflareaccess.com` portal
- **Auto-refresh** — App list refreshes every 5 minutes in the background

## Screenshots

| Popup — App Grid | Popup — Search | Settings Page |
|:---:|:---:|:---:|
| ![App Grid](screenshots/popup-apps.png) | ![Search](screenshots/popup-search.png) | ![Settings](screenshots/options.png) |

---

## Installation

### Prerequisites

- Google Chrome (or any Chromium-based browser)
- A [Cloudflare Zero Trust](https://one.dash.cloudflare.com/) account with Access applications configured
- A Cloudflare API token

### 1. Create a Cloudflare API Token

1. Go to [Cloudflare Dashboard → Profile → API Tokens](https://dash.cloudflare.com/profile/api-tokens)
2. Click **Create Token** → **Create Custom Token**
3. Give it a name (e.g. `Access Launcher Extension`)
4. Under **Permissions**, add:
   - **Account → Access: Apps and Policies → Read**
5. Optionally restrict to specific accounts
6. Click **Continue to Summary** → **Create Token**
7. Copy the token (you'll only see it once)

### 2. Load the Extension in Chrome

```bash
# Clone the repository
git clone https://github.com/scottbuscemi/cloudflare-access-launcher.git
cd cloudflare-access-launcher

# Generate the icons (requires Python 3, no extra packages)
python3 scripts/generate-icons.py
```

Then in Chrome:

1. Navigate to `chrome://extensions`
2. Enable **Developer mode** (toggle in the top-right)
3. Click **Load unpacked**
4. Select the project folder (`cloudflare-access-launcher/`)

### 3. Configure the Extension

1. Click the extension icon in the toolbar (or the puzzle piece → Cloudflare Access Launcher)
2. Click **Get Started** to open the Settings page
3. Paste your API token and click **Verify Token**
4. Select your Cloudflare account from the dropdown
5. (Optional) Enter your team domain (e.g. `acme` for `acme.cloudflareaccess.com`)
6. Click **Save Settings**

The popup will now show all your Access apps!

---

## How It Works

```
┌─────────────────────────────────────────────────────────────┐
│                     Chrome Extension                         │
│                                                              │
│  ┌──────────┐   API Token    ┌──────────────────────────┐   │
│  │  Popup   │ ─────────────▶ │   Background Worker      │   │
│  │          │                │                          │   │
│  │ App Grid │ ◀──────────── │  GET /accounts/{id}/     │   │
│  │  Search  │   App list     │       access/apps        │   │
│  │ Recent   │                └──────────┬───────────────┘   │
│  └──────────┘                           │                   │
│       │                                 ▼                   │
│       │ click                  Cloudflare API               │
│       ▼                        (api.cloudflare.com)         │
│  Open new tab                                               │
│  https://{app.domain}                                       │
└─────────────────────────────────────────────────────────────┘
         │
         ▼
  Cloudflare Access checks CF_Authorization cookie
         │
   ┌─────┴────────┐
   │ Authenticated │  → App loads directly
   │   Not authed  │  → Redirects to {team}.cloudflareaccess.com for IdP login
   └──────────────┘
```

**Two separate auth contexts:**

| What | Purpose | Credential |
|---|---|---|
| API Token | Fetch the list of apps | Cloudflare API Token |
| Access session | Actually use the apps | CF_Authorization cookie (set by your IdP via Cloudflare Access) |

The extension manages only the first — listing apps. SSO into each app is handled entirely by Cloudflare Access and your configured Identity Provider (Google, Microsoft, Okta, etc.).

---

## App Launcher Configuration in Cloudflare

For apps to appear in the extension, they must be visible in the App Launcher:

1. Go to [Zero Trust Dashboard](https://one.dash.cloudflare.com/) → **Access** → **Applications**
2. Edit an application → **Settings** tab
3. Ensure **Show in App Launcher** is enabled

Apps with `app_launcher_visible: false` are filtered out automatically.

---

## Development

```
cloudflare-access-chrome-extension/
├── manifest.json          # Extension manifest (MV3)
├── popup/
│   ├── popup.html         # Extension popup UI
│   ├── popup.js           # Popup logic — renders app grid, search, recents
│   └── popup.css          # Styles — dark theme with Cloudflare branding
├── background/
│   └── background.js      # Service worker — Cloudflare API, caching, badge
├── options/
│   ├── options.html        # Settings page
│   ├── options.js          # Token verify, account select, save/disconnect
│   └── options.css         # Settings page styles
├── icons/                  # Generated PNG icons (run generate-icons.py)
└── scripts/
    └── generate-icons.py   # Pure-Python PNG icon generator (no dependencies)
```

### Regenerating Icons

```bash
python3 scripts/generate-icons.py
```

No pip packages needed — uses only Python's `struct` and `zlib` stdlib modules.

---

## Privacy & Security

- Your API token is stored in Chrome's encrypted `chrome.storage.sync` — it never leaves your browser except to make requests to `api.cloudflare.com`.
- No data is sent to any third-party server.
- The extension only requests `storage`, `tabs`, and `alarms` permissions, plus `https://api.cloudflare.com/*` host access.

---

## Contributing

PRs welcome! This was built as an internal demo at Cloudflare. If you're a Cloudflare employee or customer who wants to extend it, go for it.

---

## License

MIT © Scott Buscemi
