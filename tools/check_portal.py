"""Check every project portal before publishing. Exit code 1 if anything is off.
Usage: python3 -I tools/check_portal.py            (from the repo root)

Checks:
- each project folder's index.html is byte-identical to assets/page.html (the design cannot drift per project)
- data.js loads, has the current schema and the required fields
- every photo and report the data points to exists, and no stray files sit in photos/
- nothing private slipped in: no e-mail addresses, no Bank Draws / next payments / neighbors
"""
import os, re, json, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REQ = ['schema', 'project', 'divs', 'construction', 'gc_fee', 'grand', 'capital', 'cc_total', 'cc_balance', 'weeks', 'inspections', 'photos', 'reports']
PROJ = ['name', 'as_of', 'physical_progress', 'account_balance']
BANNED = [r'[\w.+-]+@(?!agdmiami\.com)[\w-]+\.[\w.]+', r'Bank Draw', r'Next Payments', r'Neighbor', r'Urgent']
page = open(os.path.join(ROOT, 'assets', 'page.html'), 'rb').read()
errors = []
projects = [d for d in sorted(os.listdir(ROOT)) if os.path.isfile(os.path.join(ROOT, d, 'data.js'))]
for slug in projects:
    p = os.path.join(ROOT, slug)
    if open(os.path.join(p, 'index.html'), 'rb').read() != page: errors.append(f'{slug}: index.html differs from assets/page.html (run tools/sync_pages.py)')
    s = open(os.path.join(p, 'data.js')).read()
    m = re.search(r'window\.D = (\{.*\});\s*$', s, re.S)
    if not m: errors.append(f'{slug}: data.js unreadable'); continue
    D = json.loads(m.group(1))
    if D.get('schema') != 2: errors.append(f'{slug}: schema {D.get("schema")} (expected 2)')
    errors += [f'{slug}: missing {k}' for k in REQ if k not in D]
    errors += [f'{slug}: project.{k} missing' for k in PROJ if k not in D.get('project', {})]
    if not D.get('weeks'): errors.append(f'{slug}: no weeks')
    for f, *_ in D.get('photos', []):
        if not os.path.exists(os.path.join(p, f)): errors.append(f'{slug}: photo missing {f}')
    live = {x[0] for x in D.get('photos', [])}
    for f in os.listdir(os.path.join(p, 'photos')) if os.path.isdir(os.path.join(p, 'photos')) else []:
        if 'photos/' + f not in live: errors.append(f'{slug}: stray photo photos/{f}')
    for r in D.get('reports', []):
        if r[2] and not os.path.exists(os.path.join(p, r[2])): errors.append(f'{slug}: report missing {r[2]}')
    for b in BANNED:
        if re.search(b, s, re.I): errors.append(f'{slug}: data.js contains "{re.search(b, s, re.I).group(0)}" (private data must not be published)')
    if D.get('weeks'):
        w = D['weeks'][0]
        print(f"{slug}: as of {D['project'].get('as_of')} · paid ${w['paid']:,.0f} · balance ${w['balance']:,.0f} · progress {w['progress']}% · "
              f"{len(D['weeks'])} weeks · {len(D['photos'])} photos · {len(D['inspections'])} inspections" + (' · payments tab' if D.get('payments') else ''))
root_index = open(os.path.join(ROOT, 'index.html')).read()
if 'CNAME' not in os.listdir(ROOT): errors.append('CNAME file is missing (custom domain would break)')
print('\n'.join('ERROR ' + e for e in errors) if errors else f'OK: {len(projects)} portals checked')
sys.exit(1 if errors else 0)
