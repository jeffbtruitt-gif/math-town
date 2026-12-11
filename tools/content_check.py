#!/usr/bin/env python3
"""Math Town content check: looks for violent or inappropriate content in the game.

Scans the game's text (code, pages, styles, data, word lists) and the names inside every 3D model and image
for words about weapons, violence, gore, drugs, alcohol, gambling, scary or adult themes, and swearing.

  python3 tools/content_check.py          # scan everything; exit 1 if anything new is found
Runs before every commit (.githooks/pre-commit) and on GitHub for every push (.github/workflows/content-check.yml).

A hit that is fine in context (e.g. "crash" for a car bumping a wall) goes in tools/content_allowlist.txt with
a reason. Adding anything there needs the owner's say-so.
"""
import json, os, re, struct, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXT_EXT = {'.js', '.html', '.css', '.json', '.md', '.txt', '.svg', '.yml', '.py'}
SKIP = {'tools/content_check.py', 'tools/content_allowlist.txt', 'CLAUDE.md'}  # the rule and the check themselves

TERMS = {
  'weapons': r"guns?|gunfire|gunshot|gunner|rifles?|pistols?|shotguns?|revolvers?|firearms?|handguns?|machine ?guns?|ammo|ammunition|bullets?|"
             r"grenades?|missiles?|rockets? launcher|bazooka|cannons?|bombs?|bombing|explosives?|dynamite|tnt|landmines?|mines? field|"
             r"swords?|daggers?|knife|knives|machete|axe murder|weapons?|turret gun|sniper|crossbow|tank shell|warhead|nuke|nuclear bomb|lras|tow launcher",
  'violence': r"kill(s|ed|ing|er)?|murder\w*|shoot(s|ing|er)?|shot dead|stab\w*|slaughter\w*|massacre|assassin\w*|execut(e|ion) (him|her|them)|"
              r"behead\w*|torture\w*|strangl\w*|punch(es|ed)? (him|her)|beat (him|her) up|fight to the death|war ?zone|warfare|terroris\w*|hostage|"
              r"suicide|self[- ]harm|hang(ed)? himself|die die|death|dead body|corpses?|zombies?",
  'gore': r"blood\w*|gore|gory|guts|severed|decapitat\w*|dismember\w*|mutilat\w*",
  'adult': r"sex\w*|nude|nudity|naked|porn\w*|strip ?club|boobs?|xxx|nsfw|hooters",
  'substances': r"beer|wine|vodka|whiskey|whisky|liquor|alcohol\w*|drunk|cocktails?|cigarettes?|cigars?|smoking|vape|vaping|weed|marijuana|cocaine|heroin|meth\b|drugs?",
  'gambling': r"casino|gambl\w*|poker|slot machines?|betting|lottery",
  'language': r"fuck\w*|shit\w*|bitch\w*|bastard|damn\w*|crap|asshole|dick\b|piss\w*|hell\b|stupid|idiot|dumb\w*|retard\w*|shut up",
  'scary': r"demons?|satan\w*|devil\w*|haunted|horror|skull and crossbones|creepy clown",
}
PATTERN = re.compile(r"(?<![A-Za-z])(" + "|".join(f"(?P<{k}>{v})" for k, v in TERMS.items()) + r")(?![A-Za-z])", re.I)

def tracked_files():
    try:
        out = subprocess.run(['git', 'ls-files', '-z'], cwd=ROOT, capture_output=True, check=True).stdout.decode().split('\0')
        staged = subprocess.run(['git', 'diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'], cwd=ROOT, capture_output=True).stdout.decode().split('\0')
        return sorted({f for f in out + staged if f})
    except Exception:
        return sorted(os.path.relpath(os.path.join(d, f), ROOT) for d, _, fs in os.walk(ROOT) if '.git' not in d for f in fs)

def glb_names(path):
    """Names of nodes, meshes, materials, textures and images inside a .glb (where a gun or the like would show up)."""
    with open(path, 'rb') as fh:
        head = fh.read(20)
        if len(head) < 20 or head[:4] != b'glTF': return []
        clen = struct.unpack('<I', head[12:16])[0]
        j = json.loads(fh.read(clen))
    names = []
    for key in ('nodes', 'meshes', 'materials', 'textures', 'images', 'animations', 'skins', 'scenes'):
        for i, it in enumerate(j.get(key, [])):
            for f in ('name', 'uri'):
                if isinstance(it.get(f), str): names.append((f'{key}[{i}].{f}', it[f]))
    extras = json.dumps(j.get('asset', {}))
    names.append(('asset', extras))
    return names

def gltf_names(path):
    try: j = json.load(open(path, encoding='utf-8'))
    except Exception: return []
    names = []
    for key in ('nodes', 'meshes', 'materials', 'textures', 'images', 'animations', 'scenes'):
        for i, it in enumerate(j.get(key, [])):
            for f in ('name', 'uri'):
                if isinstance(it.get(f), str): names.append((f'{key}[{i}].{f}', it[f]))
    return names

def load_allow():
    allow = []
    p = os.path.join(ROOT, 'tools', 'content_allowlist.txt')
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            line = line.split('#', 1)[0].strip()
            if not line: continue
            parts = [x.strip() for x in line.split(' | ', 1)]
            if len(parts) >= 2: allow.append((parts[0], re.compile(parts[1], re.I)))
    return allow

def allowed(allow, path, ctx):
    return any(re.fullmatch(glob.replace('.', r'\.').replace('*', '.*'), path) and rx.search(ctx) for glob, rx in allow)

def main():
    allow, hits = load_allow(), []
    for rel in tracked_files():
        if rel in SKIP or rel.startswith('.git/'): continue
        full = os.path.join(ROOT, rel)
        if not os.path.isfile(full): continue
        ext = os.path.splitext(rel)[1].lower()
        items = []
        if ext == '.glb': items = glb_names(full)
        elif ext == '.gltf': items = gltf_names(full)
        elif ext in TEXT_EXT:
            try: items = [(f'line {n}', l) for n, l in enumerate(open(full, encoding='utf-8', errors='ignore'), 1)]
            except Exception: continue
        else:
            items = [('file name', rel)]
        for where, text in items:
            for m in PATTERN.finditer(text):
                cat = next(k for k, v in m.groupdict().items() if v)
                ctx = text.strip()[:160]
                if allowed(allow, rel, ctx): continue
                hits.append((rel, where, cat, m.group(0), ctx))
    if hits:
        print(f'Content check: {len(hits)} thing(s) to review\n')
        for rel, where, cat, word, ctx in hits: print(f'  [{cat}] {rel} {where}: "{word}"  ->  {ctx}')
        print('\nIf a hit is fine in context, add it to tools/content_allowlist.txt with a reason (needs the owner\'s OK).')
        return 1
    print('Content check: clean ✓')
    return 0

if __name__ == '__main__':
    sys.exit(main())
