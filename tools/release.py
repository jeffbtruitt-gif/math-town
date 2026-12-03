# Bump the build number and cache-bust every script: python3 tools/release.py 26
import json, os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
n = sys.argv[1]
for f in ('js/main.js', 'js/ui.js'):
    p = os.path.join(root, f); s = open(p).read()
    s = re.sub(r'build \d+', f'build {n}', s); open(p, 'w').write(s)
imports = {"three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}
for dp, _, fs in os.walk(os.path.join(root, 'js')):
    for f in sorted(fs):
        if f.endswith('.js'):
            rel = './' + os.path.relpath(os.path.join(dp, f), root).replace(os.sep, '/')
            imports[rel] = f'{rel}?v={n}'
p = os.path.join(root, 'index.html'); s = open(p).read()
s = re.sub(r'<script type="importmap">.*?</script>', '<script type="importmap">\n    ' + json.dumps({"imports": imports}) + '\n  </script>', s, flags=re.S)
s = re.sub(r'src="js/main\.js(\?v=\d+)?"', f'src="js/main.js?v={n}"', s)
s = re.sub(r'href="(css/[^"?]+)(\?v=\d+)?"', lambda m: f'href="{m.group(1)}?v={n}"', s)
open(p, 'w').write(s)
print('build', n, len(imports) - 2, 'modules')
