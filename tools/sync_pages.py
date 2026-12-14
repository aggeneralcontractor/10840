"""Copy assets/page.html into every project folder. Run after any change to the shared page.
Usage: python3 -I tools/sync_pages.py   (from the repo root)"""
import os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for d in sorted(os.listdir(ROOT)):
    if os.path.isfile(os.path.join(ROOT, d, 'data.js')):
        shutil.copy(os.path.join(ROOT, 'assets', 'page.html'), os.path.join(ROOT, d, 'index.html')); print('synced', d)
