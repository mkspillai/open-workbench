from pathlib import Path
import hashlib,base64
p=Path(__file__).parent
template=(p/'app.html').read_text()
parts={'/* CSS */':(p/'style.css').read_text(),'/* CORE */':(p/'core.js').read_text(),'/* UI */':(p/'ui.js').read_text()}
for marker,source in parts.items():
    assert template.count(marker)==1 and '</script' not in source.lower() and '</style' not in source.lower()
    template=template.replace(marker,source)
hashes=" ".join("'sha256-"+base64.b64encode(hashlib.sha256(parts[k].encode()).digest()).decode()+"'" for k in ('/* CORE */','/* UI */'))
assert template.count('__HASHES__')==1
(p/'index.html').write_bytes(template.replace('__HASHES__',hashes).encode())
