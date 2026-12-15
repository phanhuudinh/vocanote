import { getWords, isDue } from '../lib/storage.js';
import { hydrateIcons } from '../lib/icons.js';

hydrateIcons();

const open = (page) => {
  chrome.tabs.create({ url: chrome.runtime.getURL(page) });
  window.close();
};
document.getElementById('review').addEventListener('click', () => open('pages/review.html'));
document.getElementById('manager').addEventListener('click', () => open('pages/manager.html'));

const words = await getWords();
const due = words.filter((w) => isDue(w)).length;
document.getElementById('total').textContent = words.length;
document.getElementById('due').textContent = due;
document.getElementById('nudge').textContent = due
  ? `hôm nay ôn ${due} từ nhé!`
  : words.length ? 'hôm nay ôn xong rồi!' : 'vở còn trống';

const list = document.getElementById('recent');
const recent = [...words].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
if (!recent.length) {
  const li = document.createElement('li');
  li.className = 'empty';
  li.textContent = 'Chưa có từ nào.';
  list.append(li);
}
for (const w of recent) {
  const li = document.createElement('li');
  const b = document.createElement('span');
  b.className = 'w';
  b.textContent = w.word;
  const vi = document.createElement('span');
  vi.className = 'vi';
  vi.textContent = w.meaningVi || w.definitionEn || '—';
  li.append(b, vi);
  list.append(li);
}
