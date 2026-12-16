# VocaNote

A Chrome extension for quickly saving English words you don't know while reading the web, then reviewing them with flashcards. The interface is in Vietnamese and looks like a graph-paper notebook ("Vở kẻ ô").

## Install

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `vocanote` folder.
4. Pin the VocaNote icon to the toolbar (puzzle-piece icon → pin).

Tabs that are already open get the extension automatically after install or reload; no need to refresh them.

## Usage

- **Save a word:** highlight a word or phrase (up to 5 words, 60 characters) on any page and click the red **+ Ghi lại** (Save) button next to it.
  The extension looks up the pronunciation, part of speech, English definition and Vietnamese meaning. Edit them if needed, then click **Ghi vào vở** (Save to notebook) or press Enter.
  The sentence containing the word and the page link are saved as context. Saving a word that is already in the notebook updates it instead of creating a duplicate.
- **Popup** (click the icon): number of saved words, words due for review today, and the 5 most recent words.
- **Notebook** ("Vở từ vựng"): search, filter (due / learned), sort, edit, delete and add words by hand;
  export **CSV** (Front/Back columns, importable into Anki or Quizlet) and back up / import **JSON**.
- **Review (flashcards):** `Space` flips the card, `1` = forgot, `2` = remembered, `P` = pronounce.
  Uses a 5-box Leitner system: a remembered card moves up a box and comes back after 0 → 1 → 3 → 7 → 14 days; a forgotten card goes back to box 1.

## Lookup sources

- English definition: [Free Dictionary API](https://dictionaryapi.dev/) (single words only).
- Vietnamese meaning: Google Translate (unofficial public endpoint; if it fails, type the meaning yourself). The same request also returns the other meanings grouped by part of speech (single words and some phrases); they are saved in the `meanings` field next to the main meaning and can be edited in the notebook.

Only the highlighted text is sent to these two services. Everything else stays in the browser (`chrome.storage.local`).
Removing the extension deletes its local data, so back up to JSON regularly or turn on Google Drive sync.

## Google Drive sync (free)

Your words are stored as one file, `vocanote.json`, in the **hidden app data folder** (appDataFolder) of your Google Drive.
The file does not show up in your Drive, other apps cannot read it, and VocaNote can only access that folder.
Sync runs about 30 seconds after each change, every 30 minutes, and when Chrome starts. When two computers edit the same word, the later edit wins.

### One-time setup: create a Google Client ID (about 10 minutes, free, no card needed)

> **Before you start:** open the notebook page and click **Sao lưu JSON** (Back up JSON) to be safe.
> Do not move or rename the `vocanote` folder after installing: an unpacked extension's ID depends on its folder path.

1. Open `chrome://extensions` and copy VocaNote's **ID** (the 32-letter string on its card).
2. Go to <https://console.cloud.google.com/>, sign in with the Google account you want to sync with, and create a **New project** (any name, e.g. `VocaNote`).
3. **APIs & Services → Library**: find **Google Drive API** and click **Enable**.
4. **Google Auth Platform** (formerly **OAuth consent screen**):
   - **Branding:** app name `VocaNote`, your email as user support and developer contact.
   - **Data access:** add the scope `.../auth/drive.appdata`.
   - **Audience:** user type **External**, and add your Gmail address under **Test users**.
5. **Clients** (or **APIs & Services → Credentials → Create credentials → OAuth client ID**):
   - Application type: **Chrome Extension**.
   - Item ID: paste the ID from step 1. Click **Create** and copy the **Client ID** (ends in `.apps.googleusercontent.com`).
6. Open `manifest.json` and replace `PASTE_YOUR_CLIENT_ID.apps.googleusercontent.com` with your Client ID.
7. In `chrome://extensions`, reload (↻) VocaNote. Open the notebook page, scroll to the bottom, click **Kết nối Google Drive** (Connect Google Drive) and allow access.

While the app is in **Testing** status, Google asks you to sign in again about every 7 days: the sync panel then says *Cần kết nối lại Google Drive* (reconnect needed), and clicking **Đồng bộ ngay** (Sync now) fixes it. To avoid this, publish the app (below).

### Optional: publish the app so you never have to sign in again

Google requires a homepage and a privacy policy before an app can be published. Both are in the `docs/` folder, ready for GitHub Pages:

1. Put `docs/` in a public GitHub repository and turn on **Settings → Pages** (deploy from the branch, `/docs` folder or root).
2. In **Google Auth Platform → Branding**, fill in:
   - Application home page: `https://<your-username>.github.io/<repo>/`
   - Application privacy policy link: `https://<your-username>.github.io/<repo>/privacy.html`
   - Application terms of service link: `https://<your-username>.github.io/<repo>/terms.html`
   - Authorized domain: `<your-username>.github.io`
   - Leave the app logo empty: uploading a logo requires Google's verification review.
3. **Audience → Publish app.** When connecting, Google shows *"Google hasn't verified this app"*: click **Advanced → Go to VocaNote** and continue. The `drive.appdata` scope does not need Google's review.

On a second computer: install the extension, repeat steps 1, 5, 6 and 7 (create another Client ID in the same project for that computer's extension ID), then click Connect. The data from both computers is merged.

To revoke access: click **Ngắt kết nối** (Disconnect) in the app and, if you like, remove VocaNote at <https://myaccount.google.com/permissions>.

## Project structure

```
manifest.json         Manifest V3
background.js         service worker: lookups and saves for the content script, sync scheduling
content/              floating save button and save card (closed Shadow DOM)
popup/                toolbar popup
pages/manager.*       notebook page (word list, import/export, sync panel)
pages/review.*        flashcards
pages/common.css      shared notebook-style design tokens
lib/storage.js        word storage, delete tombstones, Leitner scheduling
lib/lookup.js         dictionary and translation lookups
lib/sync.js           Google Drive appDataFolder sync
lib/merge.js          merge rules for sync (pure, testable)
lib/meanings.js       other meanings by part of speech: parse, clean, edit as text (pure, testable)
test/                 unit tests (node:test)
lib/icons.js          inline SVG icons
fonts/                bundled Nunito and Mynerve (latin + vietnamese subsets)
icons/                extension icons (16, 48, 128) and a 512 px logo
docs/                 homepage, privacy policy and terms of service for GitHub Pages
store/                Chrome Web Store listing text, screenshots and promo images
scripts/package.py    builds dist/vocanote-<version>.zip for the Web Store
```

## Tests

The pure modules have unit tests (Node 20+, no install needed). Run them from the project root with `node --test`.

## Fonts

The notebook design uses Nunito and Mynerve (SIL Open Font License 1.1, from Google Fonts). They are bundled in `fonts/`, so they work offline and on pages that block external fonts.
