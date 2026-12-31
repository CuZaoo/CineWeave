# CineWeave · 织影

[Chinese](#中文) · [English](#english) · [MIT](LICENSE)

## 中文

CineWeave 是基于 [Toonflow v2.0.12](https://github.com/HBAI-Ltd/Toonflow-app/tree/v2.0.12) 的独立开发版本。它把素材配对、画布生成、候选镜头筛选和成片编排放进同一个工作流。

- 在素材编排台配对图片与对白，使用单人说话、首尾帧或多图参考模板创建画布。
- 在 H3 视频节点确认最终提示词，批量生成候选镜头，上一批运行时也能再次提交。
- 在生成历史中筛选结果、返回原画布或创建调整副本。
- 在成片队列中混排视频、静帧和占位镜头，调整顺序后打包导出。

**当前为开发预览版。** 基础应用可以独立构建。编排、监控和本地生成需要另行配置扩展与模型服务。仓库不包含生产数据、私有运维代理、模型权重和密钥。

### 构建基础应用

使用 Docker Compose，在空闲的本机端口启动独立实例。

```sh
git clone https://github.com/CuZaoo/CineWeave.git
cd CineWeave
docker compose -p cineweave up --build
```

浏览器打开 http://127.0.0.1:3000 。若端口已被占用，请先在本地副本的 compose.yaml 中修改宿主端口。不要复用已有的数据卷。

扩展准备与验证步骤见 [扩展说明](cineweave/README.md)。使用自有或已获授权的素材，模型与第三方服务分别遵守其许可条款。

## English

CineWeave is an independent fork of Toonflow for AI-assisted video production. Pair images with dialogue, generate multiple takes, revisit the source canvas, and arrange selected clips or stills for export.

This is a developer preview. The Docker Compose command above starts the base application. The [optional extensions](cineweave/README.md) require separate configuration, a compatible ComfyUI installation and local models. No production data, credentials or model weights are included.

## Attribution

Based on [Toonflow](https://github.com/HBAI-Ltd/Toonflow-app) by HBAI-Ltd, under the [MIT license](LICENSE). This project is independently maintained. The bundled zip.js browser library is distributed under its [BSD 3-Clause license](apps/web/public/tf-zip-LICENSE.txt). Third-party components and assets retain their respective licenses.
