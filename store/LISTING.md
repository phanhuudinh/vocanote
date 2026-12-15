# Chrome Web Store submission: VocaNote

Copy each block into the matching field of the Chrome Web Store Developer Dashboard.

## Package

- File: `dist/vocanote-<version>.zip`, built with `python3 scripts/package.py`.
- The script leaves out `docs/`, `store/`, `README.md` and the 512 px logo, and removes any `"key"` field from the manifest.

## Store listing tab

**Name** (from the manifest): VocaNote

**Summary** (from the manifest, 114/132 characters):

> Highlight unfamiliar English words to look up and save them with Vietnamese meanings, then review with flashcards.

**Category:** Education (pick the closest education/learning category offered)

**Language:** English (add Vietnamese as a second listing language with the description below)

**Description (English):**

```
VocaNote is a vocabulary notebook for Vietnamese learners who read the English web.

Meet a word you don't know? Highlight it and click "+ Ghi lại". VocaNote looks up the pronunciation, part of speech, English definition and Vietnamese meaning, lets you edit them, and saves the word together with the sentence it came from.

FEATURES
• Save words and phrases (up to 5 words) without leaving the page you're reading
• Automatic lookup: pronunciation, English definition and Vietnamese meaning, all editable
• Pronunciation audio
• Your notebook: search, filter, edit, delete, or add words by hand
• Flashcard review with the Leitner system (spaced repetition): reviews come back after 1, 3, 7 and 14 days
• Export CSV for Anki or Quizlet, back up and restore JSON
• Optional sync between your computers through the hidden app folder of your own Google Drive
• A friendly graph-paper notebook design, with Vietnamese fonts built in

PRIVACY
VocaNote has no server of its own and does not collect your data. Your words stay in your browser and, if you turn on sync, in your own Google Drive. Only the text you highlight is sent to the dictionary and translation services to look it up.

The interface is in Vietnamese.
```

**Description (Vietnamese):**

```
VocaNote là cuốn vở từ vựng cho người Việt đọc web tiếng Anh.

Gặp từ chưa biết? Bôi đen rồi bấm "+ Ghi lại". VocaNote tự tra phiên âm, từ loại, định nghĩa tiếng Anh và nghĩa tiếng Việt, cho bạn sửa lại, rồi lưu vào vở kèm câu chứa từ đó.

TÍNH NĂNG
• Lưu từ và cụm từ (tối đa 5 từ) ngay trên trang đang đọc
• Tự tra phiên âm, định nghĩa tiếng Anh và nghĩa tiếng Việt, sửa được trước khi lưu
• Nghe phát âm
• Vở từ vựng: tìm kiếm, lọc, sửa, xoá, thêm từ bằng tay
• Ôn bằng flashcard theo phương pháp Leitner (lặp lại ngắt quãng): ôn lại sau 1, 3, 7 và 14 ngày
• Xuất CSV cho Anki hoặc Quizlet, sao lưu và khôi phục JSON
• Tuỳ chọn đồng bộ giữa các máy qua thư mục ẩn của ứng dụng trên Google Drive của chính bạn
• Giao diện vở kẻ ô thân thiện, có sẵn font tiếng Việt

QUYỀN RIÊNG TƯ
VocaNote không có máy chủ riêng và không thu thập dữ liệu của bạn. Từ vựng nằm trong trình duyệt và, nếu bật đồng bộ, trong Google Drive của chính bạn. Chỉ đoạn chữ bạn bôi đen được gửi tới dịch vụ từ điển và dịch để tra nghĩa.
```

**Graphic assets** (all in `store/`):

| Field | File |
|---|---|
| Store icon (128×128) | `icon-128.png` |
| Screenshots (1280×800) | `screenshot-1-save.png`, `screenshot-2-popup.png`, `screenshot-3-notebook.png`, `screenshot-4-review.png` |
| Small promo tile (440×280) | `promo-small-440x280.png` |
| Marquee promo tile (1400×560, optional) | `promo-marquee-1400x560.png` |

**Homepage URL:** https://phanhuudinh.github.io/vocanote/

**Support URL:** https://github.com/phanhuudinh/vocanote/issues (turn on Issues in the repo settings) or leave empty

## Privacy practices tab

**Single purpose:**

```
VocaNote lets users save English words they highlight on web pages, with automatically looked-up meanings, into a personal vocabulary notebook, and review them with flashcards.
```

**Permission justifications:**

| Permission | Justification |
|---|---|
| `storage` | Stores the user's word list, review progress and settings locally in the browser. |
| `unlimitedStorage` | The word list keeps the sentence and page each word came from; over months of use it can exceed the default local storage quota, and losing saved words would break the core feature. |
| `scripting` | Right after install or update, injects the content script into tabs that are already open, so the "+ Ghi lại" button works there without reloading every tab. |
| `identity` | Signs the user in with Google only when they choose to turn on Google Drive sync, to get a token for the drive.appdata scope. |
| `alarms` | Schedules the optional Google Drive sync: about 30 seconds after a change (so a review session is one upload) and every 30 minutes. |
| Host permission `<all_urls>` | The core feature: shows the "+ Ghi lại" button when the user highlights a word on any web page they read, and injects that script into already-open tabs after install. |
| Host permissions `api.dictionaryapi.dev`, `translate.googleapis.com` | Looks up the English definition and Vietnamese meaning of the highlighted text. |
| Host permission `www.googleapis.com` | Reads and writes the sync file in the user's Google Drive app data folder (optional sync). |

**Remote code:** No, I am not using remote code. (All JavaScript is in the package; the extension only fetches JSON data from the APIs above.)

**Data usage** (tick these and leave the rest unticked):

- [x] **Website content**: the highlighted text is sent to the dictionary and translation services; the sentence around it is saved with the word.
- [x] **Web history**: the title and address of the page a word was saved from are stored with the word.

Both stay in the user's browser and, only if the user turns on sync, in the user's own Google Drive. The developer never receives them.

Then tick all three certifications:

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://phanhuudinh.github.io/vocanote/privacy.html

## Distribution tab

- Payments: Free of charge.
- Visibility: **Public** when Google Drive sync works for everyone (OAuth consent screen published). **Unlisted** until then, if you only want to share the link.
- Regions: All regions.

## Submission steps

1. **Developer account:** sign in at <https://chrome.google.com/webstore/devconsole> with the Google account that will own the listing, pay the one-time US$5 registration fee, verify your contact email and set a publisher name.
2. **Upload:** *Add new item* → upload `dist/vocanote-1.2.0.zip`. The item is now a draft with its own **item ID** (shown in the dashboard). It is different from your unpacked extension's ID.
3. **OAuth client for the store ID:** in Google Cloud Console → Google Auth Platform → **Clients** → *Create client* → type **Chrome Extension**, Item ID = the store item ID. Put the new Client ID in `manifest.json` (`oauth2.client_id`), raise `version` (e.g. `1.2.1`), run `python3 scripts/package.py`, and upload the new zip on the dashboard's **Package** tab.
4. **Fill in** the Store listing, Privacy practices and Distribution tabs from the sections above.
5. **Submit for review.** Because of the `<all_urls>` host permission, the review can take from a few days to a few weeks.

After the store version is installed, remove the unpacked copy. Your words come back through Google Drive sync: open the notebook page in the store version, click **Kết nối Google Drive**, and the data from Drive is merged in. Export a JSON backup from the unpacked copy first, to be safe.

While the OAuth consent screen is in **Testing**, only the Gmail addresses listed as test users can turn on sync; everyone else gets "Access blocked". The rest of the extension works for everyone.
