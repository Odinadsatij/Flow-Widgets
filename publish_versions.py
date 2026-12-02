from pathlib import Path
import hashlib,json,re
p=Path(__file__).resolve().parent
m=json.loads((p/'versions.json').read_text(encoding='utf-8'))
for key,item in m['widgets'].items():
    f=p/item['file']; raw=f.read_bytes(); code=raw.decode('utf-8')
    match=re.match(r'// FLOW-PAYLOAD '+re.escape(key)+r' (\d+\.\d+\.\d+)\r?\n',code)
    if not match: raise SystemExit('Invalid payload marker: '+f.name)
    if b'\r\n' in raw: raw=raw.replace(b'\r\n',b'\n');f.write_bytes(raw)
    item.update(version=match[1],sha256=hashlib.sha256(raw).hexdigest())
(p/'versions.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('versions.json updated')
