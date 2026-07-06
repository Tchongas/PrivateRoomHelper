// syncClient.js — REST client for the Private Room Helper sync server

let _baseUrl = null;
let _enabled = false;
let _auto    = false;
let _author  = '';
let _token   = '';

export function configureSyncClient({ enabled, auto = false, url, author = '', token = '' }) {
  _enabled = !!enabled;
  _auto    = !!auto;
  _baseUrl = url ? url.replace(/\/$/, '') : null;
  _author  = author;
  _token   = token;
}

export function isSyncEnabled() {
  return _enabled && !!_baseUrl;
}

export function isAutoSyncEnabled() {
  return _enabled && _auto && !!_baseUrl;
}

function authHeaders(extra = {}) {
  const h = { ...extra };
  if (_token) h['Authorization'] = `Bearer ${_token}`;
  return h;
}

async function request(method, path, body) {
  const res = await fetch(`${_baseUrl}${path}`, {
    method,
    headers: body ? authHeaders({ 'Content-Type': 'application/json' }) : authHeaders(),
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

// List all preset names from the server
export async function syncListPresets() {
  const data = await request('GET', '/presets');
  return data.presets;
}

// Fetch full data for every preset from the server
export async function syncGetAllPresets() {
  return request('GET', '/presets/all');
}

// Fetch a single preset by name
export async function syncGetPreset(name) {
  return request('GET', `/presets/${encodeURIComponent(name)}`);
}

// Push a preset to the server (create or update)
export async function syncPushPreset(name, data) {
  return request('POST', `/presets/${encodeURIComponent(name)}`, data);
}

// Delete a preset from the server
export async function syncDeletePreset(name) {
  const res = await fetch(`${_baseUrl}/presets/${encodeURIComponent(name)}`, {
    method: 'DELETE',
    headers: authHeaders({ 'x-author': _author || 'unknown' }),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

// Fetch activity history from the server
export async function syncGetHistory() {
  const data = await request('GET', '/history');
  return data.history || [];
}

// Ping to check if server is reachable
export async function syncPing() {
  try {
    await request('GET', '/presets');
    return true;
  } catch {
    return false;
  }
}
