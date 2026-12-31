# CineWeave extensions

## Prepare an isolated staging directory

Use Python 3.10+ on Linux. Run from the repository root.

```sh
cp cineweave/example.json cineweave/local.json
python3 cineweave/stage.py cineweave/local.json cineweave/out
```

The destination must be new. The example uses non-routable names. Set PROJECT and EPISODE to clean directory names, GATEWAY and SECONDARY to your own hostnames, and ASR_CONTEXT to the recognition language. BIND and CLIENT restrict the optional vocal service. Keep local configuration and generated output out of version control.

## Integration checklist

1. Build the base application. In an isolated Linux installation, place the generated web files and links beside the built web index, and add a deferred script tag loading /comfy_hud.js before the closing body tag. The source templates contain placeholders and must be rendered first.
2. Initialize an **empty** /app/data volume with the generated data tree. Give the application user write access. Supply your own reference media for the three example canvases.
3. Configure cineweaveLocal in the application. Review worker URLs, ports, custom ComfyUI nodes, model filenames and memory profiles in the rendered provider and poller. The examples are deployment-specific and require adaptation.
4. Start the poller with Bun in the same network namespace as the application. It serves the local scheduler on loopback port 19437. Do not attach separate schedulers to the same GPU pool.
5. Optional speech features require FFmpeg and whisper-cli with local weights. The optional vocals.py helper requires PyTorch, HTDemucs and FFmpeg. It is intended only for a trusted private network.

The HUD links expose workspace media to clients of the web service. Restrict access to trusted local users. Never publish a rendered staging tree or point a test instance at a production data volume.

## 中文说明

先复制示例配置，在本地填写工作区名称、模型服务地址和音频服务访问范围。运行上面的脚本只会生成独立目录，不会启动服务。将生成的 web 文件放到构建后的网页目录，在页面末尾加载 /comfy_hud.js。使用新数据卷初始化 data 目录，在应用所在网络空间用 Bun 启动 comfy_hud_poller.ts。模型文件、节点、算力配置和端口需按实际部署调整。扩展仅供受信任的本地环境使用。
