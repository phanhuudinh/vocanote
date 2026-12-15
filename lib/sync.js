// Google Drive sync. The whole notebook is one JSON file in the Drive "appDataFolder":
// a hidden folder only this extension can see, which does not show up in the user's Drive.
// Runs in the background service worker.

import { getWords, replaceAll, getTombstones, setTombstones } from './storage.js';
import { mergeData, hashData } from './merge.js';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FILE_NAME = 'vocanote.json';
const STATE_KEY = 'syncState';

export async function getSyncState() {
  const data = await chrome.storage.local.get(STATE_KEY);
  return { enabled: false, fileId: null, lastSyncAt: 0, lastError: '', lastHash: '', ...data[STATE_KEY] };
}

async function setSyncState(patch) {
  const next = { ...(await getSyncState()), ...patch };
  await chrome.storage.local.set({ [STATE_KEY]: next });
  return next;
}

// The OAuth client ID lives in manifest.json ("oauth2.client_id"); see README.
export function isConfigured() {
  const id = chrome.runtime.getManifest().oauth2?.client_id || '';
  return /\.apps\.googleusercontent\.com$/.test(id) && !id.startsWith('PASTE_');
}

async function getToken(interactive) {
  const res = await chrome.identity.getAuthToken({ interactive });
  const token = typeof res === 'string' ? res : res?.token;
  if (!token) throw new Error('Chưa đăng nhập Google');
  return token;
}

// fetch() against Google APIs, refreshing a stale cached token once on 401.
async function gfetch(url, init, ctx) {
  let res = await fetch(url, { ...init, headers: { ...init?.headers, Authorization: 'Bearer ' + ctx.token } });
  if (res.status === 401) {
    await chrome.identity.removeCachedAuthToken({ token: ctx.token });
    ctx.token = await getToken(ctx.interactive);
    res = await fetch(url, { ...init, headers: { ...init?.headers, Authorization: 'Bearer ' + ctx.token } });
  }
  return res;
}

async function check(res, what) {
  if (res.ok) return res;
  let detail = '';
  try { detail = (await res.json())?.error?.message || ''; } catch {}
  throw new Error(`${what} thất bại (${res.status}${detail ? ': ' + detail : ''})`);
}

async function findFile(ctx) {
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const res = await check(await gfetch(`${API}/files?spaces=appDataFolder&q=${q}&fields=files(id)`, {}, ctx), 'Tìm file trên Drive');
  return (await res.json()).files?.[0]?.id || null;
}

async function download(ctx, fileId) {
  const res = await gfetch(`${API}/files/${fileId}?alt=media`, {}, ctx);
  if (res.status === 404) return null;
  await check(res, 'Tải dữ liệu từ Drive');
  const data = await res.json();
  return { words: Array.isArray(data?.words) ? data.words : [], tombstones: data?.tombstones || {} };
}

async function upload(ctx, fileId, dataset) {
  const body = JSON.stringify({ app: 'VocaNote', version: 1, savedAt: Date.now(), ...dataset });
  if (fileId) {
    const res = await gfetch(`${UPLOAD}/files/${fileId}?uploadType=media`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body,
    }, ctx);
    if (res.status !== 404) { await check(res, 'Lưu lên Drive'); return fileId; }
  }
  const boundary = 'vocanote' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' });
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const res = await check(await gfetch(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart,
  }, ctx), 'Tạo file trên Drive');
  return (await res.json()).id;
}

async function readLocal() {
  return { words: await getWords(), tombstones: await getTombstones() };
}

let running = null;

// Pull the Drive copy, merge it with this computer's data, save both sides.
export function syncNow({ interactive = false } = {}) {
  if (running) return running;
  running = (async () => {
    try {
      if (!isConfigured()) throw new Error('Chưa cấu hình Google Client ID trong manifest.json');
      const ctx = { token: await getToken(interactive), interactive };
      const state = await getSyncState();
      let fileId = state.fileId || (await findFile(ctx));
      let remote = fileId ? await download(ctx, fileId) : null;
      if (fileId && !remote) { fileId = await findFile(ctx); remote = fileId ? await download(ctx, fileId) : null; }

      let merged = mergeData(await readLocal(), remote);
      // Re-read right before writing so an edit made during the network round trip is kept.
      const local = await readLocal();
      merged = mergeData(local, merged);
      const hash = hashData(merged);

      if (hash !== hashData(local)) {
        await setSyncState({ lastHash: hash }); // tells the change listener this write is ours
        await replaceAll(merged.words);
        await setTombstones(merged.tombstones);
      }
      if (!remote || hashData(remote) !== hash) fileId = await upload(ctx, fileId, merged);

      return await setSyncState({ enabled: true, fileId, lastSyncAt: Date.now(), lastError: '', lastHash: hash });
    } catch (err) {
      const msg = String(err?.message || err);
      await setSyncState({ lastError: /OAuth2|not granted|revoked|did not approve|user/i.test(msg) && !interactive
        ? 'Cần kết nối lại Google Drive' : msg });
      throw err;
    } finally {
      running = null;
    }
  })();
  return running;
}

export async function disconnect() {
  await chrome.identity.clearAllCachedAuthTokens();
  return setSyncState({ enabled: false, fileId: null, lastError: '', lastHash: '' });
}

// Should a local change trigger an upload? (Skips the write syncNow itself just made.)
export async function isOwnWrite() {
  const state = await getSyncState();
  return hashData(await readLocal()) === state.lastHash;
}
