"""Render a local staging tree. No network, service startup or deployment."""
import json,re,sys
from pathlib import Path
root=Path(__file__).resolve().parent
cfg=json.loads(Path(sys.argv[1]).read_text())
out=Path(sys.argv[2])
def value(match):
    v=cfg[match[1]]
    if not isinstance(v,str) or not re.fullmatch(r'[\w .，。、（）/\-]+',v) or '..' in v:
        raise ValueError(match[1])
    if match[1] in ('PROJECT','EPISODE') and ('/' in v or v.strip() in ('','.')):
        raise ValueError(match[1])
    return v
out.mkdir(parents=True,exist_ok=False)
for f in (root/'src').iterdir():
    if not f.is_file() or f.suffix not in {'.js','.ts','.py'}: continue
    s=re.sub(r'@@(\w+)@@',value,f.read_bytes().decode())
    (out/f.name).write_bytes(s.encode())
for name,data in json.loads((root/'templates/canvases.json').read_text()).items():
    p=out/'workspace'/name
    if not p.resolve().is_relative_to((out/'workspace').resolve()): raise ValueError(name)
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(data if isinstance(data,str) else json.dumps(data,ensure_ascii=False,indent=2))
