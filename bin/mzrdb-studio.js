'use strict';

const shared = require('../functions/shared');
const { MZRdb } = require('../file/index');
const crypto = require('node:crypto');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const LOOPBACK_HOST_RE = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i;
const LOOPBACK_ORIGIN_RE = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i;

function isAllowedHost(hostHeader) {
  return typeof hostHeader === 'string' && LOOPBACK_HOST_RE.test(hostHeader.trim());
}

function isAllowedOrigin(originHeader) {
  if (!originHeader) return true;

  return typeof originHeader === 'string' && LOOPBACK_ORIGIN_RE.test(originHeader.trim());
}

function isValidToken(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');

  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

function safeEqualsSecret(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;

  return crypto.timingSafeEqual(sha256Buffer(provided), sha256Buffer(expected));
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function sanitizeCssColor(value) {
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  if (/^(?:rgb|rgba|hsl|hsla)\(\s*[0-9.%,\s/-]+\)$/i.test(trimmed)) return trimmed;

  return null;
}

function parseCookies(header) {
  const cookies = {};

  if (!header || typeof header !== 'string') return cookies;

  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;

    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();

    if (k) {
      try {
        cookies[k] = decodeURIComponent(v);
      } catch {
        cookies[k] = v;
      }
    };
  }

  return cookies;
}

function normalizeAllEntries(raw) {
  if (Array.isArray(raw)) {
    const out = {};

    for (const item of raw) {
      if (item && item.key !== undefined) out[item.key] = item.value;
    }

    return out;
  };

  return raw && typeof raw === 'object' ? raw : {};
}

const NON_DISK_ADAPTERS = new Set([
  'memory', 'memorydb',
  'redis', 'redisdb',
  'postgres', 'postgresdb', 'postgresql',
  'mysql', 'mysqldb',
  'firebase', 'firebasedb',
  'mongo', 'mongodb',
]);

async function createSafetyBackup(db, options = {}) {
  const data = normalizeAllEntries(await db.all());
  if (Object.keys(data).length === 0) return null;

  const adapterName = String(db.adapterName || options.adapter || '').toLowerCase();
  const baseDir = options.backupDir
    ? path.resolve(options.backupDir)
    : (options.folder || (db.folder && !NON_DISK_ADAPTERS.has(adapterName))
      ? path.resolve(options.folder || db.folder || 'mzrdb', '.backups')
      : path.join(os.tmpdir(), 'mzrdb-backups'));

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(baseDir, `pre-delete-all-${stamp}.json`);
  const json = JSON.stringify(data, null, 2);
  const payload = db.encryptionKey ? shared.encryptText(json, db.encryptionKey) : json;

  shared.atomicWriteFile(backupPath, payload);
  return backupPath;
}

const STUDIO_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src 'self' https://raw.githubusercontent.com https://mzrdb.js.org",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

const REMOTE_LOGO_PNG = 'https://raw.githubusercontent.com/mzrcode/mzrdb/main/assets/logo.png';
const REMOTE_FAVICON_SVG = 'https://mzrdb.js.org/favicon.svg';
const REMOTE_FAVICON_ICO = 'https://raw.githubusercontent.com/mzrcode/mzrdb/main/assets/favicon.ico';

const ASSETS_DIR = path.resolve(__dirname, '../assets');

function tryReadLocalAsset(filename) {
  try {
    const filePath = path.join(ASSETS_DIR, filename);
    if (fs.existsSync(filePath)) return fs.readFileSync(filePath);
  } catch { }

  return null;
}

const LOCAL_FAVICON_SVG = tryReadLocalAsset('favicon.svg');
const LOCAL_LOGO_SVG = tryReadLocalAsset('logo.svg');
const LOCAL_FAVICON_ICO = tryReadLocalAsset('favicon.ico');

function renderStudioHtml(meta) {
  const safeAdapter = escapeHtml(meta.adapter || 'jsondb');
  const safeTitle = escapeHtml(meta.title || 'mzrdb Studio');
  const readonlyFlag = meta.readonly ? 'true' : 'false';
  const faviconSvgHref = LOCAL_FAVICON_SVG ? '/favicon.svg' : REMOTE_FAVICON_SVG;
  const faviconIcoHref = LOCAL_FAVICON_ICO ? '/favicon.ico' : REMOTE_FAVICON_ICO;
  const logoSrc = LOCAL_LOGO_SVG ? '/logo.svg' : REMOTE_LOGO_PNG;
  const theme = meta.theme && typeof meta.theme === 'object' ? meta.theme : {};
  const customPrimary = sanitizeCssColor(theme.primary);
  const customBg = sanitizeCssColor(theme.background);
  const customSurface = sanitizeCssColor(theme.surface);
  const customMuted = sanitizeCssColor(theme.muted);
  const customText = sanitizeCssColor(theme.text);

  const customThemeCss = [
    customPrimary ? `--focus: ${customPrimary}; --btn-primary-bg: ${customPrimary};` : '',
    customBg ? `--bg: ${customBg};` : '',
    customSurface ? `--surface: ${customSurface};` : '',
    customMuted ? `--muted: ${customMuted};` : '',
    customText ? `--text: ${customText};` : '',
  ].filter(Boolean).join(' ');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <script>
    try {
      const saved = localStorage.getItem('mzrdb-studio-scheme');
      if (saved === 'light' || saved === 'dark') {
        document.querySelector('meta[name="color-scheme"]').content = saved;
      };
    } catch {}
  </script>
  <title>${safeTitle} (${safeAdapter})</title>
  <link rel="icon" type="image/svg+xml" href="${faviconSvgHref}">
  <link rel="icon" type="image/png" href="${REMOTE_LOGO_PNG}">
  <link rel="shortcut icon" href="${faviconIcoHref}">
  <style>
    @layer base, components;

    :root {
      --bg-light: #fafafa;
      --bg-dark: #09090b;
      --surface-light: #ffffff;
      --surface-dark: #111113;
      --subtle-light: #f4f4f5;
      --subtle-dark: #18181b;
      --hover-light: #f4f4f5;
      --hover-dark: #18181b;
      --active-light: #eaecef;
      --active-dark: #202024;
      --border-light: #e4e4e7;
      --border-dark: #242428;
      --border-strong-light: #d4d4d8;
      --border-strong-dark: #34343a;
      --tree-line-light: #e4e4e7;
      --tree-line-dark: #27272c;
      --text-light: #09090b;
      --text-dark: #f4f4f5;
      --muted-light: #71717a;
      --muted-dark: #a1a1aa;
      --btn-primary-bg-light: #18181b;
      --btn-primary-bg-dark: #f4f4f5;
      --btn-primary-fg-light: #fafafa;
      --btn-primary-fg-dark: #09090b;
      --btn-primary-hover-light: #27272a;
      --btn-primary-hover-dark: #ffffff;
      --focus-light: #2563eb;
      --focus-dark: #60a5fa;
      --danger-light: #dc2626;
      --danger-dark: #f87171;
      --danger-hover-light: #fef2f2;
      --danger-hover-dark: #241416;
      --scrollbar-thumb-light: #d4d4d8;
      --scrollbar-thumb-dark: #2e2e34;
      --syn-key-light: #0369a1;
      --syn-key-dark: #93c5fd;
      --syn-str-light: #15803d;
      --syn-str-dark: #86efac;
      --syn-num-light: #b45309;
      --syn-num-dark: #fcd34d;
      --syn-bool-light: #6d28d9;
      --syn-bool-dark: #c4b5fd;
      --syn-null-light: #be123c;
      --syn-null-dark: #fda4af;
      --syn-punct-light: #71717a;
      --syn-punct-dark: #71717a;

      --bg: var(--bg-light);
      --surface: var(--surface-light);
      --subtle: var(--subtle-light);
      --hover: var(--hover-light);
      --active: var(--active-light);
      --border: var(--border-light);
      --border-strong: var(--border-strong-light);
      --tree-line: var(--tree-line-light);
      --text: var(--text-light);
      --muted: var(--muted-light);
      --btn-primary-bg: var(--btn-primary-bg-light);
      --btn-primary-fg: var(--btn-primary-fg-light);
      --btn-primary-hover: var(--btn-primary-hover-light);
      --focus: var(--focus-light);
      --danger: var(--danger-light);
      --danger-hover: var(--danger-hover-light);
      --scrollbar-thumb: var(--scrollbar-thumb-light);
      --syn-key: var(--syn-key-light);
      --syn-str: var(--syn-str-light);
      --syn-num: var(--syn-num-light);
      --syn-bool: var(--syn-bool-light);
      --syn-null: var(--syn-null-light);
      --syn-punct: var(--syn-punct-light);

      color-scheme: light dark;
      accent-color: var(--focus);
      scrollbar-width: thin;
      scrollbar-color: var(--scrollbar-thumb) transparent;
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg: var(--bg-dark);
        --surface: var(--surface-dark);
        --subtle: var(--subtle-dark);
        --hover: var(--hover-dark);
        --active: var(--active-dark);
        --border: var(--border-dark);
        --border-strong: var(--border-strong-dark);
        --tree-line: var(--tree-line-dark);
        --text: var(--text-dark);
        --muted: var(--muted-dark);
        --btn-primary-bg: var(--btn-primary-bg-dark);
        --btn-primary-fg: var(--btn-primary-fg-dark);
        --btn-primary-hover: var(--btn-primary-hover-dark);
        --focus: var(--focus-dark);
        --danger: var(--danger-dark);
        --danger-hover: var(--danger-hover-dark);
        --scrollbar-thumb: var(--scrollbar-thumb-dark);
        --syn-key: var(--syn-key-dark);
        --syn-str: var(--syn-str-dark);
        --syn-num: var(--syn-num-dark);
        --syn-bool: var(--syn-bool-dark);
        --syn-null: var(--syn-null-dark);
        --syn-punct: var(--syn-punct-dark);
      }
    }

    :root:has(> head > meta[name="color-scheme"][content="dark"]) {
      color-scheme: dark;
      --bg: var(--bg-dark);
      --surface: var(--surface-dark);
      --subtle: var(--subtle-dark);
      --hover: var(--hover-dark);
      --active: var(--active-dark);
      --border: var(--border-dark);
      --border-strong: var(--border-strong-dark);
      --tree-line: var(--tree-line-dark);
      --text: var(--text-dark);
      --muted: var(--muted-dark);
      --btn-primary-bg: var(--btn-primary-bg-dark);
      --btn-primary-fg: var(--btn-primary-fg-dark);
      --btn-primary-hover: var(--btn-primary-hover-dark);
      --focus: var(--focus-dark);
      --danger: var(--danger-dark);
      --danger-hover: var(--danger-hover-dark);
      --scrollbar-thumb: var(--scrollbar-thumb-dark);
      --syn-key: var(--syn-key-dark);
      --syn-str: var(--syn-str-dark);
      --syn-num: var(--syn-num-dark);
      --syn-bool: var(--syn-bool-dark);
      --syn-null: var(--syn-null-dark);
      --syn-punct: var(--syn-punct-dark);
    }

    :root:has(> head > meta[name="color-scheme"][content="light"]) {
      color-scheme: light;
      --bg: var(--bg-light);
      --surface: var(--surface-light);
      --subtle: var(--subtle-light);
      --hover: var(--hover-light);
      --active: var(--active-light);
      --border: var(--border-light);
      --border-strong: var(--border-strong-light);
      --tree-line: var(--tree-line-light);
      --text: var(--text-light);
      --muted: var(--muted-light);
      --btn-primary-bg: var(--btn-primary-bg-light);
      --btn-primary-fg: var(--btn-primary-fg-light);
      --btn-primary-hover: var(--btn-primary-hover-light);
      --focus: var(--focus-light);
      --danger: var(--danger-light);
      --danger-hover: var(--danger-hover-light);
      --scrollbar-thumb: var(--scrollbar-thumb-light);
      --syn-key: var(--syn-key-light);
      --syn-str: var(--syn-str-light);
      --syn-num: var(--syn-num-light);
      --syn-bool: var(--syn-bool-light);
      --syn-null: var(--syn-null-light);
      --syn-punct: var(--syn-punct-light);
    }

    @layer base {
      :where(html, body, header, nav, main, div, search, ul, li, table, pre, button, input, textarea, dialog) {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
        background: var(--bg);
        color: var(--text);
        line-height: 1.5;
        -webkit-font-smoothing: antialiased;
      }

      :where(a:any-link, button, input, textarea):focus-visible {
        outline: 2px solid var(--focus);
        outline-offset: 2px;
      }
    }

    @layer components {
      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }

      .scroller {
        scrollbar-width: thin;
        scrollbar-color: var(--scrollbar-thumb) transparent;
      }

      @supports not (scrollbar-width: thin) {
        .scroller::-webkit-scrollbar { width: 8px; height: 8px; }
        .scroller::-webkit-scrollbar-track { background: transparent; }
        .scroller::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); border-radius: 999px; }
      }

      .skip-link {
        position: absolute;
        left: -9999px;
        top: 0;
        padding: 0.5rem 1rem;
        background: var(--btn-primary-bg);
        color: var(--btn-primary-fg);
        z-index: 100;
      }
      .skip-link:focus { left: 0.5rem; top: 0.5rem; }

      header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.7rem 1.25rem;
        background: var(--surface);
        border-bottom: 1px solid var(--border);
      }

      header h1 {
        margin: 0;
        font-size: 0.98rem;
        font-weight: 600;
        letter-spacing: -0.01em;
        display: flex;
        align-items: center;
        gap: 0.55rem;
      }

      .brand-logo {
        display: block;
        flex: none;
      }

      .brand-sub {
        color: var(--muted);
        font-weight: 500;
      }

      .meta-sep {
        color: var(--border-strong);
        font-weight: 400;
      }

      .meta-text {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.78rem;
        font-weight: 400;
        color: var(--muted);
      }

      .toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.45rem;
      }

      button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        min-block-size: 32px;
        padding: 0.28rem 0.72rem;
        border-radius: 6px;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text);
        cursor: pointer;
        font: inherit;
        font-size: 0.82rem;
        font-weight: 500;
        transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
      }

      .ui-icon {
        width: 14px;
        height: 14px;
        flex: none;
        display: block;
      }

      .tree-icon {
        width: 14px;
        height: 14px;
        flex: none;
        color: var(--muted);
        margin-inline-end: 0.35rem;
      }

      .tree-row[data-active="true"] .tree-icon {
        color: var(--text);
      }

      button:hover:not(:disabled) {
        background: var(--hover);
        border-color: var(--border-strong);
      }

      button.primary {
        background: var(--btn-primary-bg);
        border-color: var(--btn-primary-bg);
        color: var(--btn-primary-fg);
      }

      button.primary:hover:not(:disabled) {
        background: var(--btn-primary-hover);
        border-color: var(--btn-primary-hover);
      }

      button.ghost {
        border-color: transparent;
        background: transparent;
        color: var(--muted);
        padding: 0.2rem 0.5rem;
        min-block-size: 28px;
        font-size: 0.8rem;
      }

      button.ghost:hover:not(:disabled) {
        background: var(--hover);
        border-color: var(--border);
        color: var(--text);
      }

      button.danger {
        color: var(--danger);
        border-color: transparent;
        background: transparent;
      }

      button.danger:hover:not(:disabled) {
        background: var(--danger-hover);
        border-color: color-mix(in oklab, var(--danger) 35%, transparent);
      }

      dialog button.danger {
        border-color: color-mix(in oklab, var(--danger) 45%, transparent);
      }

      .layout {
        display: grid;
        grid-template-columns: 260px 1fr;
        min-height: calc(100vh - 55px);
      }

      @media (max-width: 820px) {
        .layout { grid-template-columns: 1fr; }
      }

      nav {
        background: var(--surface);
        border-inline-end: 1px solid var(--border);
        padding: 0.85rem 0.55rem;
        max-height: calc(100vh - 55px);
        overflow: auto;
      }

      nav h2 {
        margin: 0 0 0.55rem 0.45rem;
        font-size: 0.7rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--muted);
      }

      /* Clean unified tree with subtle L/T branch guides */
      .tree-list, .tree-children {
        list-style: none;
        margin: 0;
        padding: 0;
      }

      .tree-list {
        display: flex;
        flex-direction: column;
        gap: 1px;
      }

      .tree-item {
        position: relative;
      }

      .tree-children {
        position: relative;
        margin: 1px 0 3px 0.85rem;
        padding-inline-start: 0.7rem;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }

      .tree-children[hidden] {
        display: none;
      }

      .tree-children > .tree-item::before {
        content: "";
        position: absolute;
        inset-inline-start: -0.7rem;
        top: -1px;
        bottom: -1px;
        width: 1px;
        background: var(--tree-line);
      }

      .tree-children > .tree-item:last-child::before {
        bottom: auto;
        height: 16px;
      }

      .tree-children > .tree-item::after {
        content: "";
        position: absolute;
        inset-inline-start: -0.7rem;
        top: 15px;
        width: 0.6rem;
        height: 1px;
        background: var(--tree-line);
      }

      .tree-row {
        display: flex;
        align-items: center;
        border-radius: 6px;
        padding: 0 0.45rem 0 0.25rem;
        min-block-size: 30px;
        transition: background-color 120ms ease;
      }

      .tree-row:hover {
        background: var(--hover);
      }

      .tree-row[data-active="true"] {
        background: var(--active);
      }

      .tree-row[data-active="true"] .tree-label {
        color: var(--text);
        font-weight: 600;
      }

      .tree-toggle {
        min-block-size: 24px;
        min-inline-size: 20px;
        padding: 0;
        border: none;
        background: transparent;
        color: var(--muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .tree-toggle:hover:not(:disabled) {
        background: transparent;
        border-color: transparent;
        color: var(--text);
      }

      .tree-chevron {
        width: 12px;
        height: 12px;
        transition: transform 140ms ease;
      }

      .tree-toggle[aria-expanded="true"] .tree-chevron {
        transform: rotate(90deg);
      }

      .tree-leaf-dot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 14px;
        height: 14px;
        margin-inline-end: 0.15rem;
        flex-shrink: 0;
      }

      .tree-leaf-dot::before {
        content: "";
        width: 4px;
        height: 4px;
        border-radius: 999px;
        background: var(--muted);
        opacity: 0.6;
      }

      .tree-select {
        flex: 1;
        min-width: 0;
        min-block-size: 28px;
        padding: 0.15rem 0.2rem;
        border: none;
        background: transparent;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.45rem;
        text-align: left;
      }

      .tree-select:hover:not(:disabled) {
        background: transparent;
        border-color: transparent;
      }

      .tree-label-wrap {
        display: inline-flex;
        align-items: center;
        min-width: 0;
        flex: 1;
      }

      .tree-label {
        font-size: 0.84rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--text);
      }

      .tree-count {
        font-size: 0.74rem;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-variant-numeric: tabular-nums;
        color: var(--muted);
        flex-shrink: 0;
      }

      main {
        padding: 1.15rem 1.35rem;
        display: flex;
        flex-direction: column;
        gap: 0.85rem;
        min-width: 0;
      }

      .controls {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: center;
        justify-content: space-between;
      }

      search.search-group {
        position: relative;
        display: flex;
        align-items: center;
        flex: 1;
        max-width: 380px;
      }

      .search-icon {
        position: absolute;
        inset-inline-start: 0.65rem;
        width: 14px;
        height: 14px;
        color: var(--muted);
        pointer-events: none;
      }

      .search-group input[type="search"] {
        padding-inline-start: 2rem;
      }

      input[type="search"], input[type="text"], input[type="number"], textarea {
        width: 100%;
        min-block-size: 34px;
        padding: 0.35rem 0.65rem;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--surface);
        color: var(--text);
        font: inherit;
        font-size: 0.84rem;
      }

      input:focus, textarea:focus {
        outline: none;
        border-color: var(--border-strong);
      }

      textarea {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.82rem;
        min-height: 150px;
      }

      .status {
        font-size: 0.8rem;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
      }

      .table-wrapper {
        overflow: auto;
        max-inline-size: 100%;
        max-block-size: 76vh;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface);
      }

      table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        text-align: left;
        font-size: 0.85rem;
      }

      thead th {
        position: sticky;
        inset-block-start: 0;
        background: var(--subtle);
        z-index: 1;
        padding: 0.55rem 0.9rem;
        border-bottom: 1px solid var(--border);
        font-size: 0.72rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--muted);
      }

      tbody tr:hover {
        background: var(--hover);
      }

      tbody tr:not(:last-child) th,
      tbody tr:not(:last-child) td {
        border-bottom: 1px solid var(--border);
      }

      tbody th, tbody td {
        padding: 0.6rem 0.9rem;
        vertical-align: top;
      }

      tbody th {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.83rem;
        font-weight: 600;
        word-break: break-word;
      }

      .key-prefix {
        color: var(--muted);
        font-weight: 400;
      }

      .type-text {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.78rem;
        color: var(--muted);
        white-space: nowrap;
      }

      pre.val {
        margin: 0;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.81rem;
        line-height: 1.45;
        white-space: pre-wrap;
        word-break: break-word;
        max-height: 155px;
        overflow: auto;
      }

      pre.val-block {
        padding: 0.45rem 0.65rem;
        border-radius: 6px;
        border: 1px solid var(--border);
        background: var(--subtle);
      }

      .tok-key { color: var(--syn-key); }
      .tok-str { color: var(--syn-str); }
      .tok-num { color: var(--syn-num); }
      .tok-bool { color: var(--syn-bool); }
      .tok-null { color: var(--syn-null); }
      .tok-punct { color: var(--syn-punct); }

      .row-actions {
        display: flex;
        gap: 0.25rem;
        white-space: nowrap;
      }

      dialog {
        max-width: min(540px, 92vw);
        width: 100%;
        border: 1px solid var(--border);
        border-radius: 10px;
        padding: 1.25rem;
        background: var(--surface);
        color: var(--text);
      }

      dialog::backdrop {
        background: rgba(0, 0, 0, 0.55);
      }

      dialog h1 {
        margin: 0 0 0.9rem;
        font-size: 1rem;
        font-weight: 600;
      }

      .field {
        margin-bottom: 0.85rem;
        display: flex;
        flex-direction: column;
        gap: 0.28rem;
      }

      .field-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }

      .field-tools {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
      }

      .editor-mode {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.72rem;
        color: var(--muted);
      }

      .json-editor {
        position: relative;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--subtle);
        overflow: hidden;
      }

      .json-editor:focus-within {
        border-color: var(--border-strong);
        outline: 2px solid var(--focus);
        outline-offset: 1px;
      }

      .json-editor-highlight,
      .json-editor-input {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.83rem;
        line-height: 1.5;
        tab-size: 2;
        padding: 0.6rem 0.72rem;
        margin: 0;
        border: 0;
        white-space: pre-wrap;
        word-break: break-word;
        overflow-wrap: break-word;
      }

      .json-editor-highlight {
        position: absolute;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
        color: var(--text);
      }

      .json-editor-input {
        position: relative;
        z-index: 1;
        display: block;
        width: 100%;
        min-height: 170px;
        background: transparent;
        color: transparent;
        caret-color: var(--text);
        resize: vertical;
      }

      .json-editor-input:focus-visible {
        outline: none;
      }

      .json-editor-input::selection {
        background: color-mix(in oklab, var(--focus) 28%, transparent);
      }

      @media (forced-colors: active) {
        .json-editor-highlight { display: none; }
        .json-editor-input { color: FieldText; background: Field; }
      }

      .field label {
        font-size: 0.8rem;
        font-weight: 500;
        color: var(--muted);
      }

      .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 1rem;
      }

      .menu-anchor {
        position: fixed;
        inline-size: 0;
        block-size: 0;
        pointer-events: none;
        anchor-name: --ctx-anchor;
      }

      .ctx-menu {
        margin: 0;
        inset: auto;
        min-inline-size: 196px;
        padding: 0.3rem;
        border: 1px solid var(--border-strong);
        border-radius: 8px;
        background: var(--surface);
        color: var(--text);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.32);
        position-anchor: --ctx-anchor;
        position-area: block-end span-inline-end;
        position-try: flip-inline, flip-block, flip-start;
      }

      .ctx-menu:not(:popover-open) {
        display: none;
      }

      .ctx-menu.ctx-fallback-open {
        display: block;
        position: fixed;
        z-index: 200;
      }

      .ctx-header {
        padding: 0.25rem 0.5rem 0.35rem;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.72rem;
        color: var(--muted);
        border-bottom: 1px solid var(--border);
        margin-bottom: 0.25rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-inline-size: 220px;
      }

      .ctx-item {
        width: 100%;
        min-block-size: 30px;
        padding: 0.3rem 0.55rem;
        border: none;
        border-radius: 5px;
        background: transparent;
        color: var(--text);
        justify-content: flex-start;
        gap: 0.5rem;
        font-size: 0.81rem;
        font-weight: 400;
      }

      .ctx-item:hover:not(:disabled),
      .ctx-item:focus-visible {
        background: var(--hover);
        border-color: transparent;
        outline: none;
      }

      .ctx-item.ctx-danger {
        color: var(--danger);
      }

      .ctx-item.ctx-danger:hover:not(:disabled),
      .ctx-item.ctx-danger:focus-visible {
        background: var(--danger-hover);
      }

      .ctx-sep {
        height: 1px;
        background: var(--border);
        margin: 0.25rem 0.35rem;
      }

      @media (forced-colors: active) {
        .tree-row[data-active="true"] {
          outline: 2px solid Highlight;
        }
        .ctx-item:focus-visible {
          outline: 2px solid Highlight;
        }
      }

      .login-overlay {
        position: fixed;
        inset: 0;
        z-index: 300;
        display: grid;
        place-items: center;
        padding: 1.25rem;
        background: var(--bg);
      }

      .login-card {
        width: min(380px, 100%);
        border: 1px solid var(--border);
        border-radius: 10px;
        background: var(--surface);
        padding: 1.35rem;
        box-shadow: 0 18px 50px rgba(0, 0, 0, 0.25);
      }

      .login-card h2 {
        margin: 0 0 0.35rem;
        font-size: 1.05rem;
      }

      .login-card p {
        margin: 0 0 1rem;
        font-size: 0.84rem;
        color: var(--muted);
      }

      .events-drawer {
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface);
        padding: 0.75rem 0.95rem;
      }

      .events-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        margin-bottom: 0.55rem;
      }

      .events-head h2 {
        margin: 0;
        font-size: 0.78rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--muted);
      }

      .events-list {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        max-height: 185px;
        overflow: auto;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.78rem;
      }

      .event-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.35rem 0.55rem;
        border: 1px solid var(--border);
        border-radius: 6px;
        background: var(--subtle);
      }

      .event-badge {
        font-weight: 600;
        color: var(--focus);
        text-transform: uppercase;
        font-size: 0.7rem;
      }

      .check-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.84rem;
      }

      .check-row input[type="checkbox"] {
        width: auto;
        min-block-size: auto;
      }

      [hidden] {
        display: none !important;
      }

      ${customThemeCss ? `:root { ${customThemeCss} }` : ''}
    }

  </style>
</head>
<body>
  <div id="login-screen" class="login-overlay" hidden>
    <form id="login-form" class="login-card">
      <h2>${safeTitle}</h2>
      <p>Enter the panel password or access token to continue.</p>
      <div class="field">
        <label for="login-secret">Password / Token</label>
        <input id="login-secret" type="password" autocomplete="current-password" required placeholder="Secret">
      </div>
      <div class="status" id="login-error" role="alert"></div>
      <div class="dialog-actions">
        <button type="submit" class="primary">Unlock</button>
      </div>
    </form>
  </div>
  <a href="#main-content" class="skip-link">Skip to content</a>
  <header>
    <h1>
      <img src="${logoSrc}" alt="" width="24" height="24" class="brand-logo">
      <span>${safeTitle}</span>
      <span class="meta-sep" aria-hidden="true">/</span>
      <span class="meta-text" id="meta-adapter">${safeAdapter}</span>
      <span class="meta-sep" aria-hidden="true">·</span>
      <span class="meta-text" id="meta-size">...</span>
    </h1>
    <div class="toolbar">
      <button type="button" id="refresh-btn">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
        Refresh
      </button>
      <button type="button" id="events-toggle-btn">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
        <span>Events (<span id="events-count">0</span>)</span>
      </button>
      <button type="button" id="export-btn">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>
        Export
      </button>
      <button type="button" id="import-btn">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/></svg>
        Import
      </button>
      <button type="button" class="danger" id="delete-all-btn">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        Delete All
      </button>
      <button type="button" id="theme-btn">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>
        Theme
      </button>
      <button type="button" class="primary" id="new-key-btn">
        <svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
        New Key
      </button>
    </div>
  </header>

  <div class="layout">
    <nav aria-label="Explorer" class="scroller">
      <h2>Explorer</h2>
      <ul class="tree-list" id="table-list"></ul>
    </nav>

    <main id="main-content" tabindex="-1">
      <div class="controls">
        <search class="search-group">
          <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
          <label for="search-input" class="visually-hidden">Filter keys</label>
          <input id="search-input" type="search" placeholder="Filter keys...">
        </search>
        <div class="status" id="status-region" aria-live="polite"></div>
      </div>

      <section id="events-drawer" class="events-drawer" hidden>
        <div class="events-head">
          <h2>Live Events</h2>
          <button type="button" class="ghost" id="events-clear-btn">Clear</button>
        </div>
        <div id="events-list" class="events-list scroller">
          <div class="meta-text">No events recorded yet.</div>
        </div>
      </section>

      <div tabindex="0" role="region" aria-labelledby="table-caption" class="table-wrapper scroller">
        <table>
          <caption id="table-caption" class="visually-hidden">Database entries</caption>
          <thead>
            <tr>
              <th scope="col">Key</th>
              <th scope="col">Type</th>
              <th scope="col">Value</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody id="rows-body"></tbody>
        </table>
      </div>
    </main>
  </div>

  <dialog id="edit-dialog" aria-labelledby="edit-title">
    <h1 id="edit-title">Set Key</h1>
    <form id="edit-form" method="dialog">
      <div class="field">
        <label for="edit-key">Key path</label>
        <input id="edit-key" type="text" required placeholder="users.123.name">
      </div>
      <div class="field">
        <div class="field-head">
          <label for="edit-value">Value (JSON or plain text)</label>
          <span class="field-tools">
            <span class="editor-mode" id="edit-mode">JSON</span>
            <button type="button" class="ghost" id="format-json-btn">Format</button>
          </span>
        </div>
        <div class="json-editor">
          <pre class="json-editor-highlight" id="edit-highlight" aria-hidden="true"></pre>
          <textarea id="edit-value" class="json-editor-input scroller" spellcheck="false" autocomplete="off" autocapitalize="off" required></textarea>
        </div>
      </div>
      <div class="field">
        <label for="edit-ttl">Optional TTL (ms)</label>
        <input id="edit-ttl" type="number" min="1" placeholder="Leave empty for permanent">
      </div>
      <div class="dialog-actions">
        <button type="button" id="edit-cancel">Cancel</button>
        <button type="submit" class="primary">Save</button>
      </div>
    </form>
  </dialog>

  <dialog id="delete-dialog" aria-labelledby="delete-title">
    <h1 id="delete-title">Delete key?</h1>
    <p id="delete-msg"></p>
    <form method="dialog" class="dialog-actions">
      <button value="cancel" autofocus>Cancel</button>
      <button value="confirm" class="danger">Delete</button>
    </form>
  </dialog>

  <dialog id="import-dialog" aria-labelledby="import-title">
    <h1 id="import-title">Import JSON</h1>
    <form id="import-form" method="dialog">
      <div class="field">
        <label for="import-file">Load .json file (optional)</label>
        <input id="import-file" type="file" accept=".json,application/json">
      </div>
      <div class="field">
        <label for="import-json">JSON Object</label>
        <textarea id="import-json" spellcheck="false" required placeholder='{"users":{"1":{"name":"Ada"}}}'></textarea>
      </div>
      <label class="check-row">
        <input id="import-replace" type="checkbox">
        <span>Replace existing database data</span>
      </label>
      <div class="dialog-actions">
        <button type="button" id="import-cancel">Cancel</button>
        <button type="submit" class="primary">Import</button>
      </div>
    </form>
  </dialog>

  <span id="ctx-anchor" class="menu-anchor" aria-hidden="true"></span>
  <div id="ctx-menu" popover="auto" role="menu" aria-label="Context menu" class="ctx-menu"></div>

  <script>
    const READONLY = ${readonlyFlag};
    const CSRF_TOKEN = ${JSON.stringify(String(meta.csrfToken || ''))};
    let allEntries = {};
    let separator = '.';
    let activePath = '';
    let pendingDeleteKeys = [];
    let pendingDeleteLabel = '';
    let pendingDeleteAll = false;
    let lastEventId = 0;
    let totalEventCount = 0;
    let eventsPollTimer = null;
    const collapsedNodes = new Set();

    const loginScreen = document.getElementById('login-screen');
    const loginForm = document.getElementById('login-form');
    const loginSecret = document.getElementById('login-secret');
    const loginError = document.getElementById('login-error');
    const statusEl = document.getElementById('status-region');
    const captionEl = document.getElementById('table-caption');
    const rowsBody = document.getElementById('rows-body');
    const tableList = document.getElementById('table-list');
    const searchInput = document.getElementById('search-input');
    const newKeyBtn = document.getElementById('new-key-btn');
    const exportBtn = document.getElementById('export-btn');
    const importBtn = document.getElementById('import-btn');
    const deleteAllBtn = document.getElementById('delete-all-btn');
    const eventsToggleBtn = document.getElementById('events-toggle-btn');
    const eventsDrawer = document.getElementById('events-drawer');
    const eventsListEl = document.getElementById('events-list');
    const eventsCountEl = document.getElementById('events-count');
    const editDialog = document.getElementById('edit-dialog');
    const deleteDialog = document.getElementById('delete-dialog');
    const importDialog = document.getElementById('import-dialog');
    const editValueEl = document.getElementById('edit-value');
    const editHighlightEl = document.getElementById('edit-highlight');
    const editModeEl = document.getElementById('edit-mode');
    const formatJsonBtn = document.getElementById('format-json-btn');
    const ctxAnchor = document.getElementById('ctx-anchor');
    const ctxMenu = document.getElementById('ctx-menu');

    if (READONLY) {
      newKeyBtn.hidden = true;
      importBtn.hidden = true;
      deleteAllBtn.hidden = true;
    };

    function setStatus(msg) {
      statusEl.textContent = msg;
    }

    function getValueType(v) {
      if (v === null) return 'null';
      if (Array.isArray(v)) return 'array';

      return typeof v;
    }

    function countValueItems(v) {
      if (v === undefined) return 0;
      if (Array.isArray(v)) return v.length;
      if (v && typeof v === 'object') return Object.keys(v).length;

      return 1;
    }

    function formatTypeWithCount(v) {
      const t = getValueType(v);
      if (t === 'array') return 'array (' + v.length + ')';
      if (t === 'object') return 'object (' + Object.keys(v).length + ')';

      return t;
    }

    function createSvgIcon(paths, cls) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', cls || 'ui-icon');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.8');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');

      for (const d of paths) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

        path.setAttribute('d', d);
        svg.appendChild(path);
      }

      return svg;
    }

    const ICONS = {
      layers: ['M12 2 2 7l10 5 10-5-10-5Z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'],
      folder: ['M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z'],
      folderOpen: ['M6 14l1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2'],
      keyLeaf: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z', 'M14 2v6h6'],
      edit: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'],
      trash: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
      plus: ['M12 5v14', 'M5 12h14'],
      copy: ['M8 8h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z', 'M4 16H3a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1'],
      duplicate: ['M16 16v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2h4', 'M10 4h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'],
      refresh: ['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'],
      unfold: ['m7 15 5 5 5-5', 'm7 9 5-5 5 5'],
      fold: ['m7 20 5-5 5 5', 'm7 4 5 5 5-5'],
    };

    function createChevronSvg() {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

      svg.setAttribute('viewBox', '0 0 16 16');
      svg.setAttribute('class', 'tree-chevron');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

      path.setAttribute('d', 'M6 3.5L10.5 8L6 12.5');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.6');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(path);

      return svg;
    }

    function appendTok(parent, text, cls) {
      const span = document.createElement('span');
      if (cls) span.className = cls;

      span.textContent = text;
      parent.appendChild(span);
    }

    function renderHighlightedValue(container, val, indent) {
      const pad = '  '.repeat(indent);
      const nextPad = '  '.repeat(indent + 1);

      if (val === null) {
        appendTok(container, 'null', 'tok-null');

        return;
      };

      if (typeof val === 'boolean') {
        appendTok(container, String(val), 'tok-bool');

        return;
      };

      if (typeof val === 'number') {
        appendTok(container, String(val), 'tok-num');

        return;
      };

      if (typeof val === 'string') {
        appendTok(container, JSON.stringify(val), 'tok-str');

        return;
      };

      if (Array.isArray(val)) {
        if (val.length === 0) {
          appendTok(container, '[]', 'tok-punct');

          return;
        };

        appendTok(container, '[\\n', 'tok-punct');
        val.forEach((item, idx) => {
          container.appendChild(document.createTextNode(nextPad));
          renderHighlightedValue(container, item, indent + 1);

          if (idx < val.length - 1) appendTok(container, ',', 'tok-punct');

          container.appendChild(document.createTextNode('\\n'));
        });

        appendTok(container, pad + ']', 'tok-punct');
        return;
      };

      if (typeof val === 'object') {
        const entries = Object.entries(val);
        if (entries.length === 0) {
          appendTok(container, '{}', 'tok-punct');

          return;
        };

        appendTok(container, '{\\n', 'tok-punct');
        entries.forEach(([k, v], idx) => {
          container.appendChild(document.createTextNode(nextPad));
          appendTok(container, JSON.stringify(k), 'tok-key');
          appendTok(container, ': ', 'tok-punct');
          renderHighlightedValue(container, v, indent + 1);

          if (idx < entries.length - 1) appendTok(container, ',', 'tok-punct');

          container.appendChild(document.createTextNode('\\n'));
        });

        appendTok(container, pad + '}', 'tok-punct');
        return;
      };

      container.appendChild(document.createTextNode(String(val)));
    }

    function buildKeyTree() {
      const root = { children: new Map(), leafCount: 0, itemCount: 0 };

      for (const fullKey of Object.keys(allEntries).sort()) {
        const items = countValueItems(allEntries[fullKey]);

        root.leafCount += 1;
        root.itemCount += items;

        const parts = separator ? fullKey.split(separator) : [fullKey];
        let node = root;
        let currentPath = '';

        for (let i = 0; i < parts.length; i += 1) {
          const seg = parts[i];

          currentPath = currentPath ? currentPath + separator + seg : seg;

          if (!node.children.has(seg)) {
            node.children.set(seg, {
              name: seg,
              path: currentPath,
              children: new Map(),
              leafCount: 0,
              itemCount: 0,
            });
          };

          const child = node.children.get(seg);

          child.leafCount += 1;
          child.itemCount += items;
          node = child;
        }
      }

      return root;
    }

    async function fetchData() {
      setStatus('Loading...');
      const res = await fetch('/api/data', {
        headers: { 'X-MZRDB-Token': CSRF_TOKEN },
      });

      if (!res.ok) {
        setStatus('Failed to load data (' + res.status + ').');

        return;
      };

      const payload = await res.json();

      allEntries = payload.data || {};
      separator = payload.separator || '.';
      document.getElementById('meta-size').textContent = payload.size || '';
      renderSidebar();
      renderRows();
    }

    function renderTreeNodes(nodeMap, containerEl, depth) {
      for (const child of nodeMap.values()) {
        const hasChildren = child.children.size > 0;
        const isExpanded = !collapsedNodes.has(child.path);
        const isActive = activePath === child.path;

        const li = document.createElement('li');

        li.className = 'tree-item';

        const row = document.createElement('div');

        row.className = 'tree-row';
        row.dataset.active = isActive ? 'true' : 'false';

        if (hasChildren) {
          const toggleBtn = document.createElement('button');

          toggleBtn.type = 'button';
          toggleBtn.className = 'tree-toggle';
          toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
          toggleBtn.setAttribute('aria-label', (isExpanded ? 'Collapse ' : 'Expand ') + child.path);
          toggleBtn.appendChild(createChevronSvg());
          toggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();

            if (collapsedNodes.has(child.path)) collapsedNodes.delete(child.path);
            else collapsedNodes.add(child.path);

            renderSidebar();
          });

          row.appendChild(toggleBtn);
        };

        const selectBtn = document.createElement('button');

        selectBtn.type = 'button';
        selectBtn.className = 'tree-select';
        selectBtn.setAttribute('aria-current', isActive ? 'true' : 'false');

        const labelWrap = document.createElement('span');

        labelWrap.className = 'tree-label-wrap';
        const nodeIcon = createSvgIcon(
          hasChildren ? (isExpanded ? ICONS.folderOpen : ICONS.folder) : ICONS.keyLeaf,
          'tree-icon'
        );

        const labelSpan = document.createElement('span');

        labelSpan.className = 'tree-label';
        labelSpan.textContent = child.name;
        labelSpan.title = child.path;
        labelWrap.append(nodeIcon, labelSpan);

        const countSpan = document.createElement('span');

        countSpan.className = 'tree-count';
        countSpan.textContent = hasChildren ? String(child.leafCount) : String(child.itemCount);

        selectBtn.append(labelWrap, countSpan);
        selectBtn.addEventListener('click', () => {
          activePath = child.path;
          renderSidebar();
          renderRows();
        });

        row.appendChild(selectBtn);
        row.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          openNodeContextMenu(e, {
            kind: hasChildren ? 'group' : 'leaf',
            path: child.path,
            leafCount: child.leafCount,
            isExpanded,
          });
        });

        row.addEventListener('keydown', (e) => {
          if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
            e.preventDefault();
            const r = row.getBoundingClientRect();

            openNodeContextMenu({ clientX: r.left + 24, clientY: r.bottom }, {
              kind: hasChildren ? 'group' : 'leaf',
              path: child.path,
              leafCount: child.leafCount,
              isExpanded,
            });
          };
        });

        li.appendChild(row);

        if (hasChildren) {
          const ul = document.createElement('ul');

          ul.className = 'tree-children';

          if (!isExpanded) ul.hidden = true;

          renderTreeNodes(child.children, ul, depth + 1);
          li.appendChild(ul);
        };

        containerEl.appendChild(li);
      }
    }

    function renderSidebar() {
      const tree = buildKeyTree();

      tableList.textContent = '';

      const allLi = document.createElement('li');

      allLi.className = 'tree-item';

      const allRow = document.createElement('div');

      allRow.className = 'tree-row';
      allRow.dataset.active = activePath === '' ? 'true' : 'false';

      const allBtn = document.createElement('button');

      allBtn.type = 'button';
      allBtn.className = 'tree-select';
      allBtn.setAttribute('aria-current', activePath === '' ? 'true' : 'false');

      const allLabelWrap = document.createElement('span');

      allLabelWrap.className = 'tree-label-wrap';
      allLabelWrap.appendChild(createSvgIcon(ICONS.layers, 'tree-icon'));

      const allLabel = document.createElement('span');

      allLabel.className = 'tree-label';
      allLabel.textContent = 'All Entries';
      allLabelWrap.appendChild(allLabel);

      const allCount = document.createElement('span');

      allCount.className = 'tree-count';
      allCount.textContent = String(tree.leafCount);

      allBtn.append(allLabelWrap, allCount);
      allBtn.addEventListener('click', () => {
        activePath = '';
        renderSidebar();
        renderRows();
      });

      allRow.appendChild(allBtn);
      allRow.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        openNodeContextMenu(e, { kind: 'root', path: '', leafCount: tree.leafCount });
      });

      allLi.appendChild(allRow);
      tableList.appendChild(allLi);

      renderTreeNodes(tree.children, tableList, 0);
    }

    function renderRows() {
      const q = searchInput.value.trim().toLowerCase();

      rowsBody.textContent = '';

      const keys = Object.keys(allEntries).filter((k) => {
        if (activePath && k !== activePath && !k.startsWith(activePath + separator)) return false;
        if (q && !k.toLowerCase().includes(q)) return false;

        return true;
      });

      let totalItems = 0;

      for (const k of keys) {
        const val = allEntries[k];
        const isComplex = val !== null && typeof val === 'object';

        totalItems += countValueItems(val);

        const tr = document.createElement('tr');

        const th = document.createElement('th');

        th.scope = 'row';
        const lastSep = separator ? k.lastIndexOf(separator) : -1;
        if (lastSep > 0) {
          const pref = document.createElement('span');

          pref.className = 'key-prefix';
          pref.textContent = k.slice(0, lastSep + separator.length);
          const leaf = document.createTextNode(k.slice(lastSep + separator.length));

          th.append(pref, leaf);
        } else {
          th.textContent = k;
        };

        const tdType = document.createElement('td');
        const typeSpan = document.createElement('span');

        typeSpan.className = 'type-text';
        typeSpan.textContent = formatTypeWithCount(val);
        tdType.appendChild(typeSpan);

        const tdVal = document.createElement('td');
        const pre = document.createElement('pre');

        pre.className = isComplex ? 'val val-block scroller' : 'val scroller';
        renderHighlightedValue(pre, val, 0);
        tdVal.appendChild(pre);

        const tdAct = document.createElement('td');
        const wrap = document.createElement('div');

        wrap.className = 'row-actions';

        if (!READONLY) {
          const editBtn = document.createElement('button');

          editBtn.type = 'button';
          editBtn.className = 'ghost';
          editBtn.append(createSvgIcon(ICONS.edit, 'ui-icon'), document.createTextNode('Edit'));
          editBtn.setAttribute('aria-label', 'Edit ' + k);
          editBtn.addEventListener('click', () => openEdit(k, val));

          const delBtn = document.createElement('button');

          delBtn.type = 'button';
          delBtn.className = 'ghost danger';
          delBtn.append(createSvgIcon(ICONS.trash, 'ui-icon'), document.createTextNode('Delete'));
          delBtn.setAttribute('aria-label', 'Delete ' + k);
          delBtn.addEventListener('click', () => openDelete(k));

          wrap.appendChild(editBtn);
          wrap.appendChild(delBtn);
        } else {
          const span = document.createElement('span');

          span.className = 'meta-text';
          span.textContent = 'Read-only';
          wrap.appendChild(span);
        };

        tdAct.appendChild(wrap);
        tr.append(th, tdType, tdVal, tdAct);
        tr.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          openNodeContextMenu(e, { kind: 'leaf', path: k, leafCount: 1 });
        });

        rowsBody.appendChild(tr);
      }

      const scopeName = activePath || 'All Entries';
      const summary = scopeName + ' · ' + keys.length + ' key' + (keys.length === 1 ? '' : 's') +
        ' (' + totalItems + ' value' + (totalItems === 1 ? '' : 's') + ')';
      captionEl.textContent = summary;
      setStatus(summary);
    }

    function highlightJsonEditor() {
      const raw = editValueEl.value;

      editHighlightEl.textContent = '';

      const tokenRe = /"(?:\\\\.|[^"\\\\])*"|-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?|\\b(?:true|false)\\b|\\bnull\\b|[{}\\[\\]:,]/g;
      let lastIndex = 0;
      let match;

      while ((match = tokenRe.exec(raw)) !== null) {
        if (match.index > lastIndex) {
          editHighlightEl.appendChild(document.createTextNode(raw.slice(lastIndex, match.index)));
        };

        const tok = match[0];
        let cls = '';

        if (tok[0] === '"') {
          const rest = raw.slice(tokenRe.lastIndex);

          cls = /^\\s*:/.test(rest) ? 'tok-key' : 'tok-str';
        } else if (tok === 'true' || tok === 'false') {
          cls = 'tok-bool';
        } else if (tok === 'null') {
          cls = 'tok-null';
        } else if (/^[{}\\[\\]:,]$/.test(tok)) {
          cls = 'tok-punct';
        } else {
          cls = 'tok-num';
        };

        appendTok(editHighlightEl, tok, cls);
        lastIndex = tokenRe.lastIndex;
      }

      if (lastIndex < raw.length) {
        editHighlightEl.appendChild(document.createTextNode(raw.slice(lastIndex)));
      };

      if (raw.endsWith('\\n') || raw.length === 0) {
        editHighlightEl.appendChild(document.createTextNode(' '));
      };

      editHighlightEl.scrollTop = editValueEl.scrollTop;
      editHighlightEl.scrollLeft = editValueEl.scrollLeft;

      try {
        JSON.parse(raw);
        editModeEl.textContent = 'Valid JSON';
      } catch {
        editModeEl.textContent = raw.trim() ? 'Plain text' : '';
      }
    }

    function openEdit(key, val, presetKey) {
      document.getElementById('edit-title').textContent = key ? 'Edit Key' : 'New Key';
      document.getElementById('edit-key').value = presetKey !== undefined
        ? presetKey
        : (key || (activePath ? activePath + separator : ''));

      editValueEl.value = val === undefined ? '' : JSON.stringify(val, null, 2);
      document.getElementById('edit-ttl').value = '';
      highlightJsonEditor();
      editDialog.showModal();
    }

    function openDelete(key) {
      pendingDeleteAll = false;
      pendingDeleteKeys = [key];
      pendingDeleteLabel = '"' + key + '"';
      document.getElementById('delete-title').textContent = 'Delete key?';
      document.getElementById('delete-msg').textContent = 'Permanently delete "' + key + '"?';
      deleteDialog.showModal();
    }

    function openDeleteGroup(prefix) {
      const matched = Object.keys(allEntries).filter((k) => k === prefix || k.startsWith(prefix + separator));
      if (matched.length === 0) return;

      pendingDeleteAll = false;
      pendingDeleteKeys = matched;
      pendingDeleteLabel = '"' + prefix + '" (' + matched.length + ' keys)';
      document.getElementById('delete-title').textContent = 'Delete group?';
      document.getElementById('delete-msg').textContent =
        'Permanently delete ' + matched.length + ' key' + (matched.length === 1 ? '' : 's') + ' under "' + prefix + '"?';
      deleteDialog.showModal();
    }

    function openDeleteAll() {
      pendingDeleteAll = true;
      pendingDeleteKeys = [];
      pendingDeleteLabel = 'all database entries';
      document.getElementById('delete-title').textContent = 'Delete all data?';
      document.getElementById('delete-msg').textContent =
        'A JSON backup will be saved in .backups/ before permanently clearing all keys and tables.';
      deleteDialog.showModal();
    }

    function closeContextMenu() {
      if (typeof ctxMenu.hidePopover === 'function') {
        try {
          if (ctxMenu.matches(':popover-open')) ctxMenu.hidePopover();
        } catch {}
      };

      ctxMenu.classList.remove('ctx-fallback-open');
    }

    async function copyToClipboard(text, label) {
      try {
        await navigator.clipboard.writeText(text);
        setStatus('Copied ' + label + '.');
      } catch {
        setStatus('Copy failed.');
      }
    }

    function collectGroupPaths(nodeMap, out) {
      for (const child of nodeMap.values()) {
        if (child.children.size > 0) {
          out.push(child.path);
          collectGroupPaths(child.children, out);
        };
      }
    }

    function addCtxItem(label, iconKey, onClick, opts) {
      const btn = document.createElement('button');

      btn.type = 'button';
      btn.role = 'menuitem';
      btn.className = 'ctx-item' + (opts && opts.danger ? ' ctx-danger' : '');

      if (iconKey && ICONS[iconKey]) btn.appendChild(createSvgIcon(ICONS[iconKey], 'ui-icon'));

      btn.appendChild(document.createTextNode(label));
      btn.addEventListener('click', () => {
        closeContextMenu();
        onClick();
      });

      ctxMenu.appendChild(btn);
    }

    function addCtxSep() {
      const sep = document.createElement('div');

      sep.className = 'ctx-sep';
      sep.setAttribute('role', 'separator');
      ctxMenu.appendChild(sep);
    }

    function openNodeContextMenu(e, ctx) {
      closeContextMenu();
      ctxMenu.textContent = '';

      const hdr = document.createElement('div');

      hdr.className = 'ctx-header';
      hdr.textContent = ctx.path || 'All Entries';
      ctxMenu.appendChild(hdr);

      if (ctx.kind === 'root') {
        if (!READONLY) addCtxItem('New Key', 'plus', () => openEdit('', undefined, ''));

        addCtxItem('Expand All', 'unfold', () => {
          collapsedNodes.clear();
          renderSidebar();
        });

        addCtxItem('Collapse All', 'fold', () => {
          const allGroups = [];

          collectGroupPaths(buildKeyTree().children, allGroups);

          for (const g of allGroups) collapsedNodes.add(g);
          renderSidebar();
        });

        addCtxSep();
        addCtxItem('Copy All JSON', 'copy', () => copyToClipboard(JSON.stringify(allEntries, null, 2), 'all JSON'));
        addCtxItem('Refresh', 'refresh', () => fetchData());
      } else if (ctx.kind === 'group') {
        if (!READONLY) {
          addCtxItem('New Key Here', 'plus', () => openEdit('', undefined, ctx.path + separator));
        };

        addCtxItem(ctx.isExpanded ? 'Collapse' : 'Expand', ctx.isExpanded ? 'fold' : 'unfold', () => {
          if (collapsedNodes.has(ctx.path)) collapsedNodes.delete(ctx.path);
          else collapsedNodes.add(ctx.path);

          renderSidebar();
        });

        addCtxSep();
        addCtxItem('Copy Path', 'copy', () => copyToClipboard(ctx.path, '"' + ctx.path + '"'));
        addCtxItem('Copy Group JSON', 'copy', () => {
          const subset = {};

          for (const [k, v] of Object.entries(allEntries)) {
            if (k === ctx.path || k.startsWith(ctx.path + separator)) subset[k] = v;
          }

          copyToClipboard(JSON.stringify(subset, null, 2), '"' + ctx.path + '" JSON');
        });

        if (!READONLY) {
          addCtxSep();
          addCtxItem('Delete Group (' + ctx.leafCount + ')', 'trash', () => openDeleteGroup(ctx.path), { danger: true });
        };
      } else {
        const val = allEntries[ctx.path];

        if (!READONLY) {
          addCtxItem('Edit Key', 'edit', () => openEdit(ctx.path, val));
          addCtxItem('Duplicate Key', 'duplicate', () => openEdit('', val, ctx.path + '_copy'));
          addCtxSep();
        };

        addCtxItem('Copy Path', 'copy', () => copyToClipboard(ctx.path, '"' + ctx.path + '"'));
        addCtxItem('Copy Value (JSON)', 'copy', () => copyToClipboard(JSON.stringify(val, null, 2), 'value'));

        if (!READONLY) {
          addCtxSep();
          addCtxItem('Delete Key', 'trash', () => openDelete(ctx.path), { danger: true });
        };
      };

      const x = e.clientX || 0;
      const y = e.clientY || 0;
      const supportsPopover = Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover');
      const supportsAnchor = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('position-area: block-end span-inline-end');

      if (supportsPopover && supportsAnchor) {
        ctxAnchor.style.left = x + 'px';
        ctxAnchor.style.top = y + 'px';
        ctxMenu.style.removeProperty('left');
        ctxMenu.style.removeProperty('top');

        try {
          ctxMenu.showPopover({ source: ctxAnchor });
        } catch {
          ctxMenu.showPopover();
        }
      } else {
        if (supportsPopover) {
          ctxMenu.showPopover();
        } else {
          ctxMenu.classList.add('ctx-fallback-open');
        };

        const rect = ctxMenu.getBoundingClientRect();
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(8, window.innerHeight - rect.height - 8);

        ctxMenu.style.left = Math.min(x, maxLeft) + 'px';
        ctxMenu.style.top = Math.min(y, maxTop) + 'px';
      };

      const firstItem = ctxMenu.querySelector('.ctx-item');
      if (firstItem) firstItem.focus();
    }

    ctxMenu.addEventListener('keydown', (e) => {
      const items = [...ctxMenu.querySelectorAll('.ctx-item')];
      if (items.length === 0) return;

      const idx = items.indexOf(document.activeElement);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1) % items.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeContextMenu();
      };
    });

    document.addEventListener('click', (e) => {
      if (ctxMenu.classList.contains('ctx-fallback-open') && !ctxMenu.contains(e.target)) {
        closeContextMenu();
      };
    });

    newKeyBtn.addEventListener('click', () => openEdit('', undefined));
    document.getElementById('refresh-btn').addEventListener('click', fetchData);
    searchInput.addEventListener('input', renderRows);
    document.getElementById('edit-cancel').addEventListener('click', () => editDialog.close());
    editValueEl.addEventListener('input', highlightJsonEditor);
    editValueEl.addEventListener('scroll', () => {
      editHighlightEl.scrollTop = editValueEl.scrollTop;
      editHighlightEl.scrollLeft = editValueEl.scrollLeft;
    });

    editValueEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;

      e.preventDefault();
      const start = editValueEl.selectionStart;
      const end = editValueEl.selectionEnd;

      editValueEl.value = editValueEl.value.slice(0, start) + '  ' + editValueEl.value.slice(end);
      editValueEl.selectionStart = editValueEl.selectionEnd = start + 2;
      highlightJsonEditor();
    });

    formatJsonBtn.addEventListener('click', () => {
      try {
        editValueEl.value = JSON.stringify(JSON.parse(editValueEl.value), null, 2);
        highlightJsonEditor();
      } catch {}
    });

    document.getElementById('edit-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = document.getElementById('edit-key').value.trim();
      const rawVal = document.getElementById('edit-value').value;
      const ttlRaw = document.getElementById('edit-ttl').value.trim();
      let parsed;

      try { parsed = JSON.parse(rawVal); } catch { parsed = rawVal; }

      const res = await fetch('/api/set', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-MZRDB-Token': CSRF_TOKEN,
        },
        body: JSON.stringify({ key, value: parsed, ttl: ttlRaw ? Number(ttlRaw) : undefined }),
      });

      if (!res.ok) {
        const err = await res.json();

        setStatus('Error: ' + err.error);
        return;
      };

      editDialog.close();

      await fetchData();
      await pollEvents();
      setStatus('Saved "' + key + '".');
    });

    deleteDialog.addEventListener('close', async () => {
      const choice = deleteDialog.returnValue;

      deleteDialog.returnValue = '';

      if (choice !== 'confirm') return;

      if (pendingDeleteAll) {
        pendingDeleteAll = false;
        const res = await fetch('/api/delete-all', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-MZRDB-Token': CSRF_TOKEN,
          },
          body: '{}',
        });

        if (res.ok) {
          const payload = await res.json().catch(() => ({}));
          activePath = '';
          await fetchData();
          await pollEvents();
          setStatus(payload.backupPath ? 'Deleted all entries. Backup: ' + payload.backupPath : 'Deleted all entries.');
        };
        return;
      };

      if (pendingDeleteKeys.length === 0) return;

      const keysToDelete = pendingDeleteKeys.slice();
      const label = pendingDeleteLabel;

      pendingDeleteKeys = [];
      pendingDeleteLabel = '';

      const endpoint = keysToDelete.length === 1 ? '/api/delete' : '/api/delete-many';
      const body = keysToDelete.length === 1 ? { key: keysToDelete[0] } : { keys: keysToDelete };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-MZRDB-Token': CSRF_TOKEN,
        },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        if (activePath && keysToDelete.every((k) => k === activePath || k.startsWith(activePath + separator))) {
          activePath = '';
        };

        await fetchData();
        await pollEvents();
        setStatus('Deleted ' + label + '.');
      };
    });

    exportBtn.addEventListener('click', async () => {
      const res = await fetch('/api/export', {
        headers: { 'X-MZRDB-Token': CSRF_TOKEN },
      });

      if (!res.ok) {
        setStatus('Export failed (' + res.status + ').');
        return;
      };

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mzrdb-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus('Exported JSON.');
    });

    importBtn.addEventListener('click', () => {
      document.getElementById('import-file').value = '';
      document.getElementById('import-json').value = '';
      document.getElementById('import-replace').checked = false;
      importDialog.showModal();
    });

    document.getElementById('import-cancel').addEventListener('click', () => importDialog.close());

    document.getElementById('import-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;

      document.getElementById('import-json').value = await file.text();
    });

    document.getElementById('import-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      let parsed;
      try {
        parsed = JSON.parse(document.getElementById('import-json').value);
      } catch {
        setStatus('Error: Import payload must be valid JSON.');
        return;
      }

      const replace = document.getElementById('import-replace').checked;
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-MZRDB-Token': CSRF_TOKEN,
        },
        body: JSON.stringify({ data: parsed, replace }),
      });

      if (!res.ok) {
        const err = await res.json();
        setStatus('Error: ' + err.error);
        return;
      };

      importDialog.close();
      await fetchData();
      await pollEvents();
      setStatus('Imported JSON.');
    });

    deleteAllBtn.addEventListener('click', openDeleteAll);

    eventsToggleBtn.addEventListener('click', () => {
      eventsDrawer.hidden = !eventsDrawer.hidden;
    });

    document.getElementById('events-clear-btn').addEventListener('click', () => {
      totalEventCount = 0;
      eventsCountEl.textContent = '0';
      eventsListEl.innerHTML = '<div class="meta-text">No events recorded yet.</div>';
    });

    async function pollEvents() {
      try {
        const res = await fetch('/api/events?after=' + lastEventId, {
          headers: { 'X-MZRDB-Token': CSRF_TOKEN },
        });
        if (!res.ok) return;

        const payload = await res.json();
        const items = Array.isArray(payload.events) ? payload.events : [];
        if (items.length === 0) return;

        if (totalEventCount === 0) eventsListEl.textContent = '';

        for (const ev of items) {
          lastEventId = Math.max(lastEventId, ev.id);
          totalEventCount += 1;

          const row = document.createElement('div');
          row.className = 'event-row';

          const left = document.createElement('span');
          const badge = document.createElement('span');
          badge.className = 'event-badge';
          badge.textContent = ev.type;
          left.append(badge, document.createTextNode(ev.key ? ' ' + ev.key : ' (all)'));

          const time = document.createElement('span');
          time.className = 'meta-text';
          time.textContent = new Date(ev.at).toLocaleTimeString();

          row.append(left, time);
          eventsListEl.prepend(row);
        }

        while (eventsListEl.children.length > 100) {
          eventsListEl.lastElementChild.remove();
        }

        eventsCountEl.textContent = String(totalEventCount);
      } catch {}
    }

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      loginError.textContent = '';
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-MZRDB-Token': CSRF_TOKEN,
        },
        body: JSON.stringify({ password: loginSecret.value }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        loginError.textContent = err.error || 'Authentication failed.';
        return;
      };

      loginSecret.value = '';
      loginScreen.hidden = true;
      await initStudio();
    });

    document.getElementById('theme-btn').addEventListener('click', () => {
      const meta = document.querySelector('meta[name="color-scheme"]');
      const sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const currentDark = meta.content === 'dark' || (meta.content === 'light dark' && sysDark);
      const next = currentDark ? 'light' : 'dark';
      const sysMatch = (next === 'dark' && sysDark) || (next === 'light' && !sysDark);

      try {
        if (sysMatch) localStorage.removeItem('mzrdb-studio-scheme');
        else localStorage.setItem('mzrdb-studio-scheme', next);
      } catch {}
      meta.content = sysMatch ? 'light dark' : next;
    });

    window.addEventListener('storage', (e) => {
      if (e.key === 'mzrdb-studio-scheme') {
        document.querySelector('meta[name="color-scheme"]').content = e.newValue || 'light dark';
      };
    });

    async function initStudio() {
      try {
        const res = await fetch('/api/state', {
          headers: { 'X-MZRDB-Token': CSRF_TOKEN },
        });
        if (res.ok) {
          const state = await res.json();
          if (state.authRequired && !state.authenticated) {
            loginScreen.hidden = false;
            return;
          };

          const actions = state.actions || {};
          exportBtn.hidden = actions.export === false;
          importBtn.hidden = READONLY || actions.import === false;
          deleteAllBtn.hidden = READONLY || actions.deleteAll === false;

          await fetchData();
          await pollEvents();
          if (eventsPollTimer) clearInterval(eventsPollTimer);
          eventsPollTimer = setInterval(pollEvents, Number(state.pollingInterval || 1500));
          return;
        };
      } catch {}

      await fetchData();
    }

    initStudio();
  </script>
</body>
</html>`;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';

    req.on('data', (chunk) => {
      raw += chunk;

      if (raw.length > 5 * 1024 * 1024) reject(new Error('Payload too large.'));
    });

    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });

    req.on('error', reject);
  });
}

function createStudioServer(options = {}) {
  const readonly = Boolean(options.readonly);
  const ownsDb = !options.db;
  const adapterName = options.adapter || (options.db ? options.db.adapterName : 'multifile-jsondb') || 'multifile-jsondb';
  const separator = options.separator || (options.db ? options.db.seperator : '.') || '.';
  const title = String(options.title || 'mzrdb Studio');
  const authSecret = options.token || options.password || null;
  const pollingInterval = Number(options.pollingInterval || 1500);
  const actions = {
    import: true,
    export: true,
    deleteAll: true,
    ...(options.actions || {}),
  };

  const theme = options.theme && typeof options.theme === 'object' ? options.theme : {};
  const bindHost = options.host || '127.0.0.1';
  const isLoopbackOnly = LOOPBACK_HOST_RE.test(bindHost);

  const csrfToken = crypto.randomBytes(24).toString('hex');
  const sessionSecret = crypto.randomBytes(24).toString('hex');
  const expectedCookieSig = authSecret
    ? crypto.createHmac('sha256', sessionSecret).update(String(authSecret)).digest('hex')
    : null;

  const db = options.db || new MZRdb({
    adapter: adapterName,
    folder: options.folder || 'mzrdb',
    file: options.file || 'mzrdb',
    separator,
    readable: true,
    encryptionKey: options.encryptionKey || null,
    url: options.url,
    tableName: options.tableName,
    adapterOptions: options.adapterOptions,
    showSupportLink: false,
  });

  const events = [];
  let nextEventId = 1;
  const boundListeners = [];

  for (const evName of ['set', 'delete', 'clear', 'expire']) {
    if (db && typeof db.on === 'function') {
      const listener = (payload) => {
        events.push({
          id: nextEventId++,
          type: evName,
          key: payload && payload.key ? payload.key : undefined,
          at: new Date().toISOString(),
        });

        if (events.length > 250) events.shift();
      };

      boundListeners.push({ evName, listener });
      db.on(evName, listener);
    };
  }

  const isSessionAuthenticated = (req) => {
    if (!authSecret) return true;

    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ') && safeEqualsSecret(authHeader.slice(7), authSecret)) return true;

    const cookies = parseCookies(req.headers.cookie);
    if (!cookies.mzrdb_studio_auth || !expectedCookieSig) return false;

    return isValidToken(cookies.mzrdb_studio_auth, expectedCookieSig);
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');

    const baseSecurityHeaders = {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    };

    const sendJson = (status, data) => {
      res.writeHead(status, {
        ...baseSecurityHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });

      res.end(JSON.stringify(data));
    };

    try {
      if (isLoopbackOnly && !isAllowedHost(req.headers.host)) return sendJson(403, { error: 'Forbidden host header.' });

      if (url.pathname.startsWith('/api/')) {
        if (isLoopbackOnly && !isAllowedOrigin(req.headers.origin)) return sendJson(403, { error: 'Cross-origin requests are not allowed.' });

        if (!isLoopbackOnly && req.headers.origin) {
          try {
            if (new URL(req.headers.origin).host !== req.headers.host) return sendJson(403, { error: 'Cross-origin requests are not allowed.' });
          } catch {
            return sendJson(403, { error: 'Cross-origin requests are not allowed.' });
          }
        };

        const fetchSite = req.headers['sec-fetch-site'];
        if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return sendJson(403, { error: 'Cross-site requests are not allowed.' });

        const authHeader = req.headers.authorization || '';
        const hasValidBearer = Boolean(
          authSecret && authHeader.startsWith('Bearer ') && safeEqualsSecret(authHeader.slice(7), authSecret)
        );

        if (req.method === 'POST') {
          const contentType = String(req.headers['content-type'] || '').toLowerCase();

          if (!contentType.includes('application/json')) return sendJson(415, { error: 'Content-Type must be application/json.' });
        };

        if (req.method === 'POST' && url.pathname === '/api/login') {
          const body = await readJsonBody(req);
          const candidate = body.password !== undefined ? body.password : body.token;

          if (!authSecret || safeEqualsSecret(String(candidate || ''), authSecret)) {
            const headers = {
              ...baseSecurityHeaders,
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
            };

            if (expectedCookieSig) headers['Set-Cookie'] = `mzrdb_studio_auth=${expectedCookieSig}; Path=/; HttpOnly; SameSite=Strict`;

            res.writeHead(200, headers);
            res.end(JSON.stringify({ ok: true }));

            return;
          };

          return sendJson(401, { error: 'Invalid password or token.' });
        };

        if (!hasValidBearer && !isValidToken(req.headers['x-mzrdb-token'], csrfToken)) return sendJson(403, { error: 'Missing or invalid Studio session token.' });

        if (req.method === 'GET' && url.pathname === '/api/state') {
          return sendJson(200, {
            adapter: adapterName,
            separator,
            title,
            readonly,
            authRequired: Boolean(authSecret),
            authenticated: isSessionAuthenticated(req),
            pollingInterval,
            actions,
          });
        };

        if (!isSessionAuthenticated(req)) return sendJson(401, { error: 'Authentication required.' });
      };

      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, {
          ...baseSecurityHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': STUDIO_CSP,
          'Cache-Control': 'no-store',
        });

        res.end(renderStudioHtml({ adapter: adapterName, title, readonly, csrfToken, theme }));

        return;
      };

      if (req.method === 'GET' && url.pathname === '/favicon.svg' && LOCAL_FAVICON_SVG) {
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
        });

        res.end(LOCAL_FAVICON_SVG);

        return;
      };

      if (req.method === 'GET' && url.pathname === '/logo.svg' && LOCAL_LOGO_SVG) {
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
        });

        res.end(LOCAL_LOGO_SVG);

        return;
      };

      if (req.method === 'GET' && url.pathname === '/favicon.ico' && LOCAL_FAVICON_ICO) {
        res.writeHead(200, {
          'Content-Type': 'image/x-icon',
          'Cache-Control': 'public, max-age=86400',
        });

        res.end(LOCAL_FAVICON_ICO);

        return;
      };

      if (req.method === 'GET' && url.pathname === '/api/data') {
        const rawAll = await db.all();
        const data = normalizeAllEntries(rawAll);
        const tables = typeof db.adapter?.tables === 'function' ? await db.tables() : Object.keys(data);

        sendJson(200, {
          adapter: adapterName,
          separator,
          size: db.size,
          tables,
          data,
        });

        return;
      };

      if (req.method === 'GET' && url.pathname === '/api/events') {
        const after = Number(url.searchParams.get('after') || 0);

        sendJson(200, { ok: true, events: events.filter((ev) => ev.id > after) });

        return;
      };

      if (req.method === 'GET' && url.pathname === '/api/export') {
        if (actions.export === false) return sendJson(403, { error: 'Export is disabled.' });

        const rawAll = await db.all();
        const data = normalizeAllEntries(rawAll);

        res.writeHead(200, {
          ...baseSecurityHeaders,
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="mzrdb-export.json"',
          'Cache-Control': 'no-store',
        });

        res.end(JSON.stringify(data, null, 2));

        return;
      };

      if (req.method === 'POST' && url.pathname === '/api/set') {
        if (readonly) return sendJson(403, { error: 'Studio is running in read-only mode.' });

        const body = await readJsonBody(req);
        const value = await db.set(body.key, body.value, body.ttl ? { ttl: body.ttl } : undefined);

        sendJson(200, { ok: true, key: body.key, value });
        return;
      };

      if (req.method === 'POST' && url.pathname === '/api/delete') {
        if (readonly) return sendJson(403, { error: 'Studio is running in read-only mode.' });

        const body = await readJsonBody(req);
        const deleted = await db.delete(body.key);

        sendJson(200, { ok: true, deleted });
        return;
      };

      if (req.method === 'POST' && url.pathname === '/api/delete-many') {
        if (readonly) return sendJson(403, { error: 'Studio is running in read-only mode.' });

        const body = await readJsonBody(req);
        const keys = Array.isArray(body.keys) ? body.keys : [];
        const deleted = await db.deleteMany(keys);

        sendJson(200, { ok: true, deleted });
        return;
      };

      if (req.method === 'POST' && url.pathname === '/api/delete-all') {
        if (readonly) return sendJson(403, { error: 'Studio is running in read-only mode.' });
        if (actions.deleteAll === false) return sendJson(403, { error: 'deleteAll is disabled.' });

        const backupPath = actions.backupOnDeleteAll !== false && options.backupOnDeleteAll !== false
          ? await createSafetyBackup(db, options)
          : null;

        await db.deleteAll();

        sendJson(200, { ok: true, backupPath });

        return;
      };

      if (req.method === 'POST' && url.pathname === '/api/import') {
        if (readonly) return sendJson(403, { error: 'Studio is running in read-only mode.' });
        if (actions.import === false) return sendJson(403, { error: 'Import is disabled.' });

        const body = await readJsonBody(req);
        if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) return sendJson(400, { error: 'Import data must be a plain JSON object.' });

        let backupPath = null;
        if (body.replace) {
          backupPath = actions.backupOnDeleteAll !== false && options.backupOnDeleteAll !== false
            ? await createSafetyBackup(db, options)
            : null;

          await db.deleteAll();
        };

        await db.setMany(body.data);

        sendJson(200, { ok: true, backupPath });

        return;
      };

      sendJson(404, { error: 'Not found' });
    } catch (err) {
      sendJson(400, { error: err.message });
    }
  });

  server.on('close', () => {
    for (const { evName, listener } of boundListeners) {
      if (db && typeof db.off === 'function') db.off(evName, listener);
    }

    if (ownsDb) Promise.resolve(db.close()).catch(() => { });
  });

  return { server, db, csrfToken };
}

function startStudioServer(options = {}) {
  const port = options.port !== undefined ? Number(options.port) : 4545;
  const host = options.host || '127.0.0.1';
  const { server } = createStudioServer(options);

  server.listen(port, host, () => {
    const addr = server.address();
    const displayHost = host === '0.0.0.0' ? '127.0.0.1' : host;

    console.log(`mzrdb Studio listening at http://${displayHost}:${addr.port} (${options.adapter || 'multifile-jsondb'})`);
  });

  return server;
}

module.exports = { createStudioServer, startStudioServer, renderStudioHtml };