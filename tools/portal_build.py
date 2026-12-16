"""Build or update one project's owner portal data (<project>/data.js) from CMA tab dumps.

Usage (run from the repo root):
  python3 -I tools/portal_build.py --read <job.json>    # print the Spanish week, figures and brief
  python3 -I tools/portal_build.py <slug> <job.json>    # build/update <slug>/data.js

job.json (written by Claude each Friday, never committed):
{
  "dumps": {"brief": "...json", "weekly": "...json", "financial": "...json",
            "capital": "...json", "inspections": "...json", "payments": "...json or null"},
  "project": {"name": "...", "city": "...", "scope": "...", "target": "...", "cupix": "...",
              "commencement": "...", "lot_sf": 0, ...},      # static fields from the project config
  "week": {"date": "Dec 11, 2026", "done": [...], "next": [...], "after": [...]},   # English bullets
  "photos": [{"file": "/abs/path.jpg", "caption": "...", "date": "Dec 10, 2026"}],
  "report": ["November 2026 Construction Report", "Sent Dec 4, 2026", "/abs/path.pdf"] or null,
  "max_photos": 8
}
Paid, balance and progress for the week come from the Weekly Update tab, never from job.json.
Dump files are the raw JSON returned by the Google Sheets get_values tool ({"values": [...]}).
"""
import json, re, sys, os, io, datetime, difflib, shutil
SCHEMA = 2

def V(p): return json.load(open(p))['values']
def num(s):
    s = (s or '').strip()
    if s in ('', '–', '-', '$ -', '$ -   ', 'TBD'): return 0.0
    neg = s.startswith('(') or s.startswith('-') or s.startswith('$-') or s.startswith('-$')
    v = float(re.sub(r'[^\d.]', '', s) or 0)
    return -v if neg else v
def fdate(s):
    s = (s or '').strip()
    s2 = re.sub(r'(\d)(st|nd|rd|th)\b', r'\1', s)
    for f in ('%m/%d/%Y', '%B %d, %Y', '%B %d %Y', '%b %d, %Y'):
        try:
            d = datetime.datetime.strptime(s2, f); return d.strftime('%b ') + str(d.day) + d.strftime(', %Y')
        except ValueError: pass
    return s

# ---------- Financial Report ----------
def financial(rows):
    divs = []; cur = None; summ = {}
    for r in rows:
        r = r + [''] * 12
        c = r[0].strip(); label = r[1].strip()
        if not c and label:
            key = None
            if label.startswith('Construction Total'): key = 'construction'
            elif label.startswith('99.1') or 'Fee' in label and 'G' in label[:6]: key = 'gc_fee'
            elif label.startswith('Grand Total'): key = 'grand'
            if key and key not in summ: summ[key] = [num(x) for x in r[3:12]]
        if re.fullmatch(r'\d{2}', c):
            cur = [c, label, round(num(r[3])), round(num(r[4])), round(num(r[6])), round(num(r[9])), []]
            divs.append(cur)
        # only X.Y lines of this division: 3.3.1 is already inside 3.3, and 99.1 (GC Fee) has its own summary row
        elif cur and re.fullmatch(r'\d+\.\d+', c) and c.split('.')[0].zfill(2) == cur[0]:
            est, cost, paid = num(r[3]), num(r[6]), num(r[9])
            if est or cost or paid: cur[6].append([label, round(est), round(cost), round(paid)])
    missing = [k for k in ('construction', 'gc_fee', 'grand') if k not in summ]
    if missing: sys.exit(f'Financial Report: summary rows not found: {missing}')
    c, g, t = summ['construction'], summ['gc_fee'], summ['grand']
    return ([d for d in divs if any(d[2:6])],
            {"estimate": round(c[0]), "co": round(c[1]), "adjusted": round(c[2]), "cost": round(c[3]), "paid": round(c[6])},
            {"estimate": round(g[0]), "adjusted": round(g[2]), "cost": round(g[3]), "paid": round(g[6])},
            {"estimate": round(t[0]), "adjusted": round(t[2]), "cost": round(t[3]), "paid": round(t[6]), "balance": round(t[7])})

# ---------- Weekly Update tab (Spanish source; black block only) ----------
def weekly(rows):
    lines = [[c.strip() for c in r] for r in rows]
    def block(title):
        i = next(k for k, r in enumerate(lines) if any(title in c for c in r))
        out = []; k = i + 1
        while k < len(lines) and not any(lines[k]): k += 1
        while k < len(lines) and any(lines[k]): out.append(' '.join(c for c in lines[k] if c)); k += 1
        return out
    date = next(r[4] for r in lines if len(r) > 4 and r[3] == 'Fecha:')
    i = next(k for k, r in enumerate(lines) if 'PROGRESO' in r)
    nums = [c for c in lines[i + 1] if c]
    return {'date': fdate(date), 'logros': block('LOGROS'), 'proximo': block('LO PRÓXIMO'), 'siguientes': block('SIGUIENTES PASOS'),
            'paid': num(nums[0]), 'balance': num(nums[1]), 'progress': round(num(nums[2]))}

# ---------- BRIEF ----------
def brief(rows):
    kv = {}
    for r in rows:
        r = [c.strip() for c in r] + [''] * 6
        if r[1] and r[2]: kv.setdefault(r[1], r[2])
        if r[4] and r[5]: kv.setdefault(r[4].rstrip(':'), r[5])
    def n(k):
        v = kv.get(k, '').replace(',', '')
        try: return float(v) if '.' in v else int(v)
        except ValueError: return None
    out = {"bedrooms": n('Bedrooms'), "bathrooms": n('Bathrooms'), "under_ac": n('Under A/C'), "total_sf": n('Total SF'),
           "lot_sf": n('Lot Size'), "pm": kv.get('Project Manager'), "super": kv.get('Project Superintendent'),
           "architect_pm": kv.get('Architect Project Manager')}
    if kv.get('Date of Commencement'): out['commencement'] = fdate(kv['Date of Commencement'])
    return {k: v for k, v in out.items() if v not in (None, '')}

# ---------- Capital Call Schedule ----------
def capital(rows):
    req, rec = rows[2] + [''] * 30, rows[3] + [''] * 30
    tot = next(r for r in rows if len(r) > 3 and r[1].strip() == 'Total' and '$' in r[3]) + [''] * 30
    out = []
    for j in range(3, 23):
        if req[j].strip() not in ('', 'TBD') and num(tot[j]) > 0:
            got = rec[j].strip()
            out.append([f"{j-2:02d}", fdate(req[j]), '' if got in ('', 'TBD') else fdate(got.split(' (')[0]) + (' (partial)' if '(' in got else ''), round(num(tot[j]))])
    return out

# ---------- Inspections ----------
UP = {'NOC', 'FPL', 'HVAC', 'AC', 'CE', 'WASD', 'DERM', 'LV', 'CO', 'TCO', 'DOH'}
SMALL = {'of', 'and', 'for', 'to', 'the', 'a', 'on', 'in', 'or'}
def pretty(s):
    """Sentence case like the 10840 list: 'TIE BEAM/BEAM REINFORCEMENT' -> 'Tie beam / beam reinforcement'."""
    s = re.sub(r'\s*/\s*', ' / ', s.strip()); s = re.sub(r'\s+', ' ', s)
    out = []
    for i, w in enumerate(s.split(' ')):
        u = w.upper()
        if u.strip('.,()') in UP: out.append(u)
        elif i == 0: out.append(w[:1].upper() + w[1:].lower())
        else: out.append(w.lower())
    return ' '.join(out)
SECTIONS = {'DEMOLITION': 'Demolition', 'FPL': 'FPL', 'ROOF': 'Roof', 'POOL': 'Pool', 'RAILINGS': 'Railings', 'FINALS': 'Finals',
            'FENCE': 'Fence', 'ELEVATOR': 'Elevator', 'GENERATOR': 'Generator', 'SOLAR': 'Solar'}
TRADES = {'BUILDING': 'Building', 'MECHANICAL AIR': 'Mechanical', 'MECHANICAL': 'Mechanical', 'ELECTRICAL': 'Electrical',
          'PLUMBING': 'Plumbing', 'PLUMBING GAS': 'Gas', 'GAS': 'Gas'}
def sheet_inspections(rows):
    start = next((i + 1 for i, r in enumerate(rows) if 'INSPECTION' in [c.strip().upper() for c in r] and 'STATUS' in [c.strip().upper() for c in r]), 0)
    sec = None; out = []
    for r in rows[start:]:
        r = [c.strip() for c in r] + [''] * 6
        if not any(r[1:5]):
            if sec in ('DEMOLITION', 'FPL'): sec = None
            continue
        if r[1] and not r[2]: sec = r[1].upper(); continue
        if not r[2] or r[3] == 'Unnecessary': continue
        comment = r[5] if re.search(r'[a-z]', r[5]) else ''
        out.append((sec, r[1].upper(), r[2], r[3] or 'Pending', r[4], comment))
    return out
def group(sec, trade):
    if sec: return SECTIONS.get(sec, pretty(sec))
    return TRADES.get(trade, pretty(trade))
def note(status, date, comment):
    if date: return fdate(date)
    if comment and status != 'Approved': return comment.replace('inspection approved', 'approved').split(' – ')[0]
    return ''
# legacy 10840 aliases (its portal list was curated by hand before this tool existed)
ALIAS = {('Building', 'noc'): 'notice of commencement', ('Pool', 'electrical foundation grounding / bonding'): 'electrical grounding / bonding',
 ('Pool', 'building slab reinforcement'): 'steel', ('Pool', 'plumbing main drain'): 'main drain & piping', ('Pool', 'electrical underground'): 'electrical underground',
 ('Pool', 'building pool barrier'): 'barrier (building)', ('Pool', 'electrical pool barrier'): 'barrier (electrical)', ('Pool', 'electrical rough/fire penetration'): 'electrical rough',
 ('Pool', 'electrical final electrical'): 'final electrical', ('Pool', 'plumbing final plumbing'): 'final plumbing', ('Pool', 'building final building'): 'final building',
 ('Finals', 'building elevation certif/ final flood certificate'): 'elevation / flood certificate', ('Finals', 'building final as-built / topo survey'): 'as-built / topo survey',
 ('Finals', 'public works final public works'): 'public works', ('Finals', 'zoning/ce final zoning'): 'zoning', ('Finals', 'building final building'): 'building',
 ('Finals', 'electrical final electrical'): 'electrical', ('Finals', 'mechanical final mechanical'): 'mechanical', ('Finals', 'plumbing gas final plumbing gas'): 'plumbing gas',
 ('Finals', 'plumbing final plumbing'): 'plumbing'}
def inspections(rows, current):
    """First build: list straight from the sheet. Later builds: keep the published names and order, update status/date, append new rows."""
    sheet = sheet_inspections(rows)
    if not current:
        out = []; seen = set()
        for sec, trade, name, status, date, comment in sheet:
            g = group(sec, trade); nm = pretty(name)
            if g in ('Pool', 'Finals', 'Railings') and (g, nm) in seen: nm = pretty(trade + ' ' + name)
            seen.add((g, nm)); out.append([g, nm, status, note(status, date, comment)])
        return out, []
    used = set(); out = [list(x) for x in current]; notes = []
    for sec, trade, name, status, date, comment in sheet:
        g = group(sec, trade)
        keys = [pretty(name).lower(), pretty(trade + ' ' + name).lower()]
        legacy = (trade.title() + ' ' + name if g in ('Pool', 'Finals') else name).lower(); keys.append(ALIAS.get((g, legacy), legacy))
        cand = [(i, p) for i, p in enumerate(out) if p[0] == g and i not in used]
        hit = next(((i, p) for i, p in cand if p[1].lower() in keys), None)
        if not hit and cand:
            i, p = max(cand, key=lambda ip: difflib.SequenceMatcher(None, keys[-1], ip[1][1].lower()).ratio())
            if difflib.SequenceMatcher(None, keys[-1], p[1].lower()).ratio() >= .6: hit = (i, p); notes.append(f'fuzzy: {g} / {name} -> {p[1]}')
        if not hit:
            out.append([g, pretty(name), status, note(status, date, comment)]); used.add(len(out) - 1); notes.append(f'new: {g} / {pretty(name)}'); continue
        i, p = hit; used.add(i)
        new = [p[0], p[1], status, note(status, date, comment) or (p[3] if status == p[2] else '')]
        if new != p: notes.append(f'changed: {p[0]} / {p[1]}: {p[2]} {p[3]} -> {status} {new[3]}')
        out[i] = new
    return out, notes

# ---------- Payments (only projects whose investor report has a Payments tab) ----------
def payments(rows):
    head = next(i for i, r in enumerate(rows) if 'Store/Vendor' in r)
    summary = {}
    for r in rows[:head]:
        r = [c.strip() for c in r] + [''] * 6
        if r[2] and r[4]: summary[r[2].rstrip(':')] = num(r[4])
        elif r[1] == 'EXPENSES REPORT' and r[4]: summary['Total Expenses'] = num(r[4])
    out = []
    for r in rows[head + 1:]:
        r = [c.strip() for c in r] + [''] * 13
        status = r[6]
        if status not in ('Paid', 'Received') or not num(r[4]): continue
        trade = re.sub(r'^\d+(\.\d+)*\s+', '', r[1])
        out.append([fdate(r[5]), trade, r[3], r[7], round(num(r[4]), 2), r[9].replace('Capital Call ', '#'), 'in' if status == 'Received' else 'out'])
    out.sort(key=lambda x: datetime.datetime.strptime(x[0], '%b %d, %Y') if re.match(r'\w{3} \d+, \d{4}$', x[0]) else datetime.datetime.min, reverse=True)
    received = sum(x[4] for x in out if x[6] == 'in'); spent = sum(x[4] for x in out if x[6] == 'out')
    sources = [k for k in summary if k not in ('Total Expenses', 'Account Balance', 'Capital Received from')]
    return {"total_expenses": round(summary.get('Total Expenses', spent)), "capital_received": round(received),
            "received_from": ', '.join(s.title() if s.isupper() else s for s in sources if summary.get(s)),
            "account_balance": round(summary.get('Account Balance', received - spent)), "rows": out}

# ---------- main ----------
def load_data(path):
    if not os.path.exists(path): return None
    s = open(path).read()
    return json.loads(re.search(r'window\.D = (\{.*\});\s*$', s, re.S).group(1))
def save_data(path, D):
    open(path, 'w').write('/* Generated by tools/portal_build.py. Do not edit by hand. */\nwindow.D = ' + json.dumps(D, ensure_ascii=False, indent=0) + ';\n')

def main(slug, job_path):
    job = json.load(open(job_path)); dm = job['dumps']
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); pdir = os.path.join(root, slug)
    os.makedirs(os.path.join(pdir, 'photos'), exist_ok=True); os.makedirs(os.path.join(pdir, 'reports'), exist_ok=True)
    dpath = os.path.join(pdir, 'data.js'); D = load_data(dpath)
    first = D is None
    if first: D = {"schema": SCHEMA, "project": {}, "weeks": [], "inspections": [], "photos": [], "reports": []}
    D['schema'] = SCHEMA
    divs, C, F, G = financial(V(dm['financial']))
    D.update(divs=divs, construction=C, gc_fee=F, grand=G)
    D['capital'] = capital(V(dm['capital']))
    D['cc_total'] = sum(x[3] for x in D['capital']); D['cc_balance'] = G['cost'] - D['cc_total']
    w = weekly(V(dm['weekly']))
    D['project'].update(brief(V(dm['brief'])))
    D['project'].update({k: v for k, v in job.get('project', {}).items() if v not in (None, '')})
    D['project'].update(as_of=datetime.datetime.strptime(w['date'], '%b %d, %Y').strftime('%B ') + w['date'].split(' ', 1)[1],
                        physical_progress=w['progress'], account_balance=round(w['balance']))
    wk = job['week']
    if wk['date'] != w['date']: sys.exit(f"week date {wk['date']} does not match Weekly Update tab {w['date']}")
    week = {"date": w['date'], "paid": round(w['paid'], 2), "balance": round(w['balance'], 2), "progress": w['progress'],
            "done": wk['done'], "next": wk.get('next', []), "after": wk.get('after', [])}
    if job.get('report'): week['report'] = job['report'][0]
    D['weeks'] = [week] + [x for x in D['weeks'] if x['date'] != w['date']]
    D['inspections'], inotes = inspections(V(dm['inspections']), D['inspections'])
    D['payments'] = payments(V(dm['payments'])) if dm.get('payments') else None
    if not D['payments']: D.pop('payments')
    if job.get('report'):
        title, sent, src = job['report']; name = os.path.basename(src); shutil.copy(src, os.path.join(pdir, 'reports', name))
        D['reports'] = [[title, sent, 'reports/' + name]] + [r for r in D['reports'] if r[0] != title]
    if job.get('photos'):
        from PIL import Image, ImageOps
        new = []
        for p in job['photos']:
            im = ImageOps.exif_transpose(Image.open(p['file'])).convert('RGB'); im.thumbnail((1000, 1000))
            base = re.sub(r'[^a-z0-9]+', '-', (p['date'] + ' ' + p['caption']).lower()).strip('-')[:60] + '.jpg'
            im.save(os.path.join(pdir, 'photos', base), 'JPEG', quality=74, optimize=True)
            new.append(['photos/' + base, p['caption'], p['date']])
        keep = new + [x for x in D['photos'] if x[0] not in {n[0] for n in new}]
        D['photos'] = keep[:job.get('max_photos', 8)]
    live = {x[0] for x in D['photos']}
    for f in os.listdir(os.path.join(pdir, 'photos')):
        if 'photos/' + f not in live: os.remove(os.path.join(pdir, 'photos', f))
    save_data(dpath, D)
    shutil.copy(os.path.join(root, 'assets', 'page.html'), os.path.join(pdir, 'index.html'))
    print(json.dumps({"slug": slug, "first_build": first, "as_of": D['project']['as_of'], "paid": G['paid'], "cost": G['cost'],
                      "balance": D['project']['account_balance'], "progress": w['progress'], "weeks": len(D['weeks']),
                      "capital_calls": len(D['capital']), "inspections": len(D['inspections']), "photos": len(D['photos']),
                      "payments_rows": len(D['payments']['rows']) if 'payments' in D else None, "inspection_notes": inotes}, indent=1, ensure_ascii=False))

def read(job_path):
    """Print what Claude needs before writing the English week: the Spanish bullets, figures, date."""
    dm = json.load(open(job_path))['dumps']
    w = weekly(V(dm['weekly']))
    print(json.dumps({"weekly_es": w, "brief": brief(V(dm['brief'])), "capital": capital(V(dm['capital']))}, indent=1, ensure_ascii=False))

if __name__ == '__main__':
    if sys.argv[1] == '--read': read(sys.argv[2])
    else: main(sys.argv[1], sys.argv[2])
