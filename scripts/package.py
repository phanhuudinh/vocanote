#!/usr/bin/env python3
"""Build the Chrome Web Store upload: dist/vocanote-<version>.zip.

Includes only what the extension needs at runtime. The manifest's "key" field
(used locally to pin the unpacked extension to the store ID) is removed, because
the Web Store does not accept it in uploads.
"""
import json, os, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INCLUDE = ['background.js', 'content', 'fonts', 'icons', 'lib', 'pages', 'popup']
SKIP_FILES = {'.DS_Store', 'logo-512.png'}

manifest = json.load(open(os.path.join(ROOT, 'manifest.json'), encoding='utf-8'))
manifest.pop('key', None)
client_id = manifest.get('oauth2', {}).get('client_id', '')
if client_id.startswith('PASTE_'):
    sys.exit('manifest.json still has the placeholder OAuth client_id; set the real one first.')

os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
out = os.path.join(ROOT, 'dist', f"vocanote-{manifest['version']}.zip")
files = []
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    for item in INCLUDE:
        path = os.path.join(ROOT, item)
        if os.path.isfile(path):
            z.write(path, item); files.append(item); continue
        for dirpath, _, names in os.walk(path):
            for name in sorted(names):
                if name in SKIP_FILES or name.startswith('.'):
                    continue
                full = os.path.join(dirpath, name)
                rel = os.path.relpath(full, ROOT)
                z.write(full, rel); files.append(rel)
print(f'{out}  ({len(files) + 1} files, {os.path.getsize(out) // 1024} KB)')
