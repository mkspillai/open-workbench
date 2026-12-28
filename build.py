from pathlib import Path
import hashlib,base64
p=Path(__file__).parent
template=(p/'app.html').read_text(encoding="utf-8")
parts={'/* CSS */':(p/'style.css').read_text(encoding="utf-8"),'/* CORE */':(p/'core.js').read_text(encoding="utf-8")+'\n'+(p/'cv-model.js').read_text(encoding="utf-8")+'\n'+(p/'job-model.js').read_text(encoding="utf-8"),'/* UI */':(p/'cv-ui.js').read_text(encoding="utf-8")+'\n'+(p/'cv-guide.js').read_text(encoding="utf-8")+'\n'+(p/'job-ui.js').read_text(encoding="utf-8")+'\n'+(p/'ui.js').read_text(encoding="utf-8")}
for marker,source in parts.items():
    assert template.count(marker)==1 and '</script' not in source.lower() and '</style' not in source.lower()
    template=template.replace(marker,source)
hashes=" ".join("'sha256-"+base64.b64encode(hashlib.sha256(parts[k].encode("utf-8")).digest()).decode("ascii")+"'" for k in ('/* CORE */','/* UI */'))
assert template.count('__HASHES__')==1
(p/'index.html').write_bytes(template.replace('__HASHES__',hashes).encode("utf-8"))
