"""Builds app/custom-characters.html (one self-contained page) from the files in src/.

    python build.py
"""
import json, os, re
here = os.path.dirname(os.path.abspath(__file__))
read = lambda *p: open(os.path.join(here, 'src', *p), encoding='utf-8', newline='').read()

# data.js names each table of data/ as /*DATA:<file>*/: the JSON goes in as it is
data = re.sub(r'/\*DATA:(\w+)\*/', lambda m: read('data', m.group(1) + '.json'), read('data.js'))
kits, others = json.loads(read('data', 'no_collar.json')); assert not set(kits) & set(others) and {0xD86886F4, 0xE508AF44} <= set(kits)   # the avatars' own clothes
assert set(json.loads(read('data', 'own_voice.json'))) <= {c[0] for c in json.loads(read('data', 'characters.json')) if c[5]}   # only voices the app offers
js = lambda x: '<script>' + x + '</script>\n'
scripts = (js(read('lib', 'toml.min.js')) + js(read('lib', 'folders.js')) + js(read('codec.js')) + js(read('head.js')) + js(read('viewer3d.js'))
           + js(read('i18n.js') + data + read('app.js')))
html = read('page.html').replace('<!--SCRIPTS-->\n', scripts)
out = os.path.join(here, 'app', 'custom-characters.html')
open(out, 'w', encoding='utf-8', newline='\n').write(html)
print(f'{out}: {len(html.encode()) // 1024} KB')
