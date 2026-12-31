"""Prepare clean extension files for a NEW instance only. Does not launch services."""
from pathlib import Path
import subprocess,sys,json,shutil
root=Path(__file__).resolve().parent
cfg=Path(sys.argv[1])
target=Path(sys.argv[2])
target.mkdir(exist_ok=False)
out=target/'extensions'
subprocess.run([sys.executable,root/'render.py',cfg,out],check=True)
workspace=json.loads(cfg.read_text('utf8'))['PROJECT']
web=target/'web'
web.mkdir()
data=target/'data'
(data/'providers').mkdir(parents=True)
for name in ['cineweaveLocal.ts']:
    shutil.copyfile(out/name,data/'providers'/name)
shutil.copyfile(out/'comfy_hud_poller.ts',data/'comfy_hud_poller.ts')
shutil.copyfile(out/'comfy_hud.js',web/'comfy_hud.js')
shutil.copytree(out/'workspace',data/'workspaces'/workspace)
for name,rel in {'hud_media':f'workspaces/{workspace}/assets','hud_lib':'assets/成片库','hud_thumbs':'hud_thumbs',
                 'comfy_status.json':'comfy_status.json','comfy_history.json':'comfy_history.json'}.items():
    if not name.endswith('.json'): (data/rel).mkdir(exist_ok=True,parents=True)
    (web/name).symlink_to('/app/data/'+rel)
