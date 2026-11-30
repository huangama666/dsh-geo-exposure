# GEO 曝光系统

按项目查询 DeepSeek、腾讯元宝、GLM、豆包、Kimi、夸克和百度的搜索结果，比较品牌词或官网域名的命中情况，并用关键词库生成文章草稿。

## 安装

准备 Node.js 24、pnpm 和 DeepSeek Harness Web `0.2.2-rc.1`。在仓库根目录打包，用绝对路径将产物安装到 Web 配置。若使用 Harness 源码版，在 Harness 根目录用 `pnpm dsh` 代替下方的 `dsh`。

```sh
npm pack --ignore-scripts
dsh plugin --profile web add --ignore-scripts "$PWD/deepseek-ai-dsh-yuanbao-search-0.2.2-rc.1.tgz"
dsh web
```

如果当前 Web 进程未加载新插件，重启 Web 后再打开工作台。

## 开始使用

1. 在「设置 → GEO 曝光系统」启用需要的平台并填写自己的凭据。DeepSeek 可使用受支持的 Harness 登录或独立 API Key，夸克和 GLM 共用智谱密钥。
2. 从侧栏打开 GEO 曝光系统，创建项目并登记官网域名。输入关键词，选择全平台或单平台检索，按平台查看命中率、结果明细和历史。
3. 从「关键词创作」采纳扩词结果到项目关键词库。选择关键词后可分析搜索意图和文章结构，再生成并编辑 Markdown 草稿。创作使用当前 Harness 模型。

曝光指标以搜索 API 实际返回的结果为样本。项目、搜索记录和采纳词保存在当前 profile 的 `geo-exposure/history.sqlite`，平台凭据保存在 `$DSH_HOME/geo-exposure/credentials.sqlite`。

## 源码与构建

[src](src/) 保存 TypeScript 和前端源码，[lib](lib/) 保存打包产物。要重新构建，在单独的 Harness `0.2.2-rc.1` 源码检出中，将本仓的 `src/`、`locale/`、`cordis.patch.yml` 和 [development](development/) 中的工作区清单与构建配置放入 `packages/experimental/yuanbao-search/`。如果仓库带有 `runtime/` 或 `skills/`，也将这些目录放到同一位置。在 Harness 根目录安装依赖并运行 `pnpm run build:artifacts`。独立仓使用精确版本的发布清单，工作区配置由 Harness 仓库解析。

[MIT 许可证](LICENSE)。

## 署名

黄啊码负责此 Harness 插件的打包与维护，微信号为 `ama-huangama`。
