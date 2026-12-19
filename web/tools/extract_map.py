#!/usr/bin/env python3
"""Extract readable data from an un-archived Warcraft III map (Life_v2.7f).

The uploaded map was unpacked with the file names lost (File000000NN.ext), so
this tool fingerprints the files, then pulls out:

  * map metadata (war3map.w3i / war3map.j config())
  * hero roster, creep roster and item roster (object-data INI dumps produced
    by the map's SLK optimisation)
  * unit stats: HP / armour / speed / bounty / attributes from the SLK tables

Result is written to web/data/mapdata.json and used as documentation of where
the web port's content comes from.

Usage:
    python3 tools/extract_map.py ../Life_v2.7f data/mapdata.json
"""
import json
import os
import re
import struct
import sys


# --------------------------------------------------------------------------- utils
def read_text(path):
    with open(path, 'rb') as fh:
        return fh.read().decode('utf-8', 'replace')


def clean_name(s):
    if not s:
        return ''
    s = s.strip().strip('"').strip()
    s = re.sub(r'\|c[0-9a-fA-F]{8}|\|C[0-9a-fA-F]{8}|\|r\b|\|R\b|\|n\b', '', s)
    return s.strip().strip('"').strip()


def parse_slk(path):
    """Parse a WC3 SYLK-ish .slk into {row: {col: value}}."""
    rows, cur_x, cur_y = {}, None, None
    for line in read_text(path).split('\n'):
        line = line.strip('\r')
        if not line.startswith('C;'):
            continue
        val, x, y = None, cur_x, cur_y
        for part in line.split(';')[1:]:
            if not part:
                continue
            if part[0] == 'X':
                x = int(part[1:])
            elif part[0] == 'Y':
                y = int(part[1:])
            elif part[0] == 'K':
                v = part[1:]
                if len(v) >= 2 and v[0] == '"' and v[-1] == '"':
                    v = v[1:-1]
                val = v
        cur_x, cur_y = x, y
        if x and y and val is not None:
            rows.setdefault(y, {})[x] = val
    return rows


def slk_table(path, id_field):
    rows = parse_slk(path)
    header = {v: k for k, v in rows.get(1, {}).items()}
    out = {}
    for y, cells in rows.items():
        if y == 1:
            continue
        code = cells.get(header.get(id_field, 1))
        if not code:
            continue
        out[code] = {name: cells.get(col) for name, col in header.items()}
    return out


def parse_ini_sections(text):
    """INI-style object data dump -> {section: {field: value}}."""
    out = {}
    for code, body in re.findall(r'^\[([^\]]+)\]\r?\n(.*?)(?=^\[|\Z)', text, re.M | re.S):
        fields = dict(re.findall(r'^(\w+)=(.*)$', body, re.M))
        if fields:
            out.setdefault(code, {}).update(fields)
    return out


# ------------------------------------------------------------------------ parsing
def find_w3i(folder):
    """war3map.w3i starts with version 25/28/31 followed by sane counters."""
    for name in sorted(os.listdir(folder)):
        path = os.path.join(folder, name)
        if not os.path.isfile(path) or os.path.getsize(path) < 64:
            continue
        with open(path, 'rb') as fh:
            head = fh.read(12)
        if len(head) < 12:
            continue
        version, saves, editor = struct.unpack('<iii', head)
        if version in (18, 25, 28, 31) and 0 < saves < 100000 and 1000 < editor < 10000:
            return path, version, saves, editor
    return None, None, None, None


def parse_wts_like(path):
    """Pull SetMapName / SetMapDescription out of the compiled JASS config()."""
    text = read_text(path)
    name = re.search(r'SetMapName\("([^"]*)"\)', text)
    desc = re.search(r'SetMapDescription\("([^"]*)"\)', text)
    players = re.search(r'SetPlayers\((\d+)\)', text)
    return {
        'name': clean_name(name.group(1)) if name else None,
        'description': clean_name(desc.group(1)) if desc else None,
        'players': int(players.group(1)) if players else None,
    }


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join('..', 'Life_v2.7f')
    dst = sys.argv[2] if len(sys.argv) > 2 else os.path.join('data', 'mapdata.json')
    if not os.path.isdir(src):
        sys.exit(f'map folder not found: {src}')

    files = {f: os.path.join(src, f) for f in os.listdir(src)}

    # identify the interesting files by size/signature
    ini_dumps, jass, slks = {}, None, {}
    for name, path in files.items():
        if not os.path.isfile(path):
            continue
        size = os.path.getsize(path)
        if name.endswith(('.slk',)):
            head = read_text(path)[:400]
            if 'unitBalanceID' in head:
                slks['balance'] = path
            elif 'unitUIID' in head:
                slks['ui'] = path
            elif 'unitWeapID' in head:
                slks['weapon'] = path
        elif name.endswith('.xxx'):
            with open(path, 'rb') as fh:
                head = fh.read(256)
            if head.startswith(b'globals'):
                jass = path
            elif size > 100 and (b'[' in head or head[:1] == b'\xef'):
                txt = read_text(path)
                sections = parse_ini_sections(txt)
                # object-data dumps are INI text; binary blobs never yield sections
                if len(sections) >= 2:
                    ini_dumps[name] = sections

    # merge every INI dump into one object-data table
    obj = {}
    for secs in ini_dumps.values():
        for code, fields in secs.items():
            obj.setdefault(code, {}).update(fields)

    balance = slk_table(slks['balance'], 'unitBalanceID') if 'balance' in slks else {}
    ui = slk_table(slks['ui'], 'unitUIID') if 'ui' in slks else {}
    weapon = slk_table(slks['weapon'], 'unitWeapID') if 'weapon' in slks else {}

    def num(d, key, cast=float):
        v = d.get(key)
        try:
            return cast(v) if v not in (None, '') else None
        except (TypeError, ValueError):
            return None

    def unit_entry(code):
        b, u, w = balance.get(code, {}), ui.get(code, {}), weapon.get(code, {})
        name = clean_name(obj.get(code, {}).get('Name') or u.get('name'))
        # the map marks bosses with a stylised "Б o c c" name and puts the real
        # name into the tooltip, so prefer the tooltip when the name is generic
        if re.fullmatch(r'[Бб]\.?\s*o\s*c\s*c\.?|Босс|Мега\s*-?\s*[Бб]осс', name or ''):
            name = clean_name(obj.get(code, {}).get('Tip')) or name
        if not name:
            return None
        return {
            'code': code,
            'name': name,
            'level': num(b, 'level', int),
            'hp': num(b, 'HP', int),
            'armor': num(b, 'def', float),
            'speed': num(b, 'spd', int),
            'bounty': num(b, 'bountyplus', int),
            'dice': num(w, 'dice1', int),
            'sides': num(w, 'sides1', int),
            'dmgplus': num(w, 'dmgplus1', int),
            'str': num(b, 'STR', int), 'agi': num(b, 'AGI', int), 'int': num(b, 'INT', int),
            'tip': clean_name(obj.get(code, {}).get('Description'))[:220],
        }

    # codes used by the map's taverns / hero dependency list (extracted from the
    # object data "DependencyOr" fields and the map's JASS)
    hero_codes = [c for c in obj if re.match(r'^[HNUEhO][0-9A-Z]{3}$', c)
                  and (obj[c].get('Name') or '').strip('"') and
                  clean_name(obj[c].get('Description') or obj[c].get('Ubertip') or '')]
    heroes = [e for e in (unit_entry(c) for c in sorted(hero_codes)) if e]

    creep_codes = [c for c in obj if c.lower().startswith('n') and
                   re.search(r'Б o c c|б o c c|Босс|Мега', obj[c].get('Name', ''))]
    creeps = [e for e in (unit_entry(c) for c in sorted(creep_codes)) if e]

    unit_codes = set(balance) | set(ui)
    items = []
    for code, fields in obj.items():
        if code in unit_codes:
            continue
        nm = clean_name(fields.get('Name'))
        desc = clean_name(fields.get('Description'))
        if nm and desc and len(desc) > 8:
            items.append({'code': code, 'name': nm, 'description': desc[:200]})

    w3i_path, version, saves, editor = find_w3i(src)
    meta = {'file': os.path.basename(w3i_path) if w3i_path else None,
            'version': version, 'saves': saves, 'editorVersion': editor}
    if jass:
        meta.update(parse_wts_like(jass))

    data = {
        'source': 'Warcraft III custom map "Жизнь на арене" (Life in Arena) v2.7f',
        'extractedFrom': os.path.abspath(src).split(os.sep)[-1],
        'fileCount': len([f for f in os.listdir(src) if os.path.isfile(os.path.join(src, f))]),
        'meta': meta,
        'heroes': heroes,
        'creeps': creeps,
        'items': items,
        'note': 'Code raw-ids and Russian names come straight from the map. '
                'The browser port re-implements the rules; Blizzard art assets are not used.',
    }
    os.makedirs(os.path.dirname(dst) or '.', exist_ok=True)
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
    print(f'wrote {dst}: {len(heroes)} hero units, {len(creeps)} boss creeps, {len(items)} items')


if __name__ == '__main__':
    main()
