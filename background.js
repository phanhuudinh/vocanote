import { lookup } from './lib/lookup.js';
import { findWord, addWord } from './lib/storage.js';
import { syncNow, disconnect, getSyncState, isConfigured, isOwnWrite } from './lib/sync.js';

const SYNC_SOON = 'vocanote-sync-soon';
const SYNC_PERIODIC = 'vocanote-sync-periodic';

// Chrome only injects manifest content scripts into pages loaded after install/reload.
// Inject into tabs that are already open so the "+" button works without refreshing.
chrome.runtime.onInstalled.addListener(async () => {
  chrome.alarms.create(SYNC_PERIODIC, { periodInMinutes: 30 });
  backgroundSync();
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.map((tab) =>
      chrome.scripting
        .executeScript({ target: { tabId: tab.id }, files: ['content/content.js'] })
        .catch(() => {}) // chrome://, Web Store, PDF viewer… can't be scripted
    )
  );
});

// ---- Google Drive sync scheduling ----
async function backgroundSync() {
  const state = await getSyncState();
  if (state.enabled && isConfigured()) await syncNow({ interactive: false }).catch(() => {});
}

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(SYNC_PERIODIC, { periodInMinutes: 30 });
  backgroundSync();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_SOON || alarm.name === SYNC_PERIODIC) backgroundSync();
});

// Upload ~30 s after the last local change (batched, so a review session is one upload).
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !(changes.words || changes.tombstones)) return;
  const state = await getSyncState();
  if (!state.enabled || (await isOwnWrite())) return;
  chrome.alarms.create(SYNC_SOON, { delayInMinutes: 0.5 });
});

// Message API used by the content script (which cannot import modules or fetch cross-origin).
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handlers = {
    lookup: () => lookup(msg.text),
    findWord: () => findWord(msg.word),
    addWord: () => addWord(msg.data, { force: !!msg.force }),
    openPage: () => chrome.tabs.create({ url: chrome.runtime.getURL(msg.page) }),
    syncStatus: async () => ({ ...(await getSyncState()), configured: isConfigured() }),
    syncConnect: () => syncNow({ interactive: true }),
    syncNow: () => syncNow({ interactive: true }),
    syncDisconnect: () => disconnect(),
  };
  const handler = handlers[msg?.type];
  if (!handler) return false;
  Promise.resolve()
    .then(handler)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
  return true; // keep channel open for async response
});
