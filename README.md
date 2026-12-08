# 应用下载中心

陈信成的独立软件目录：[在线访问](https://cxcboss.github.io/home/)。页面支持移动设备、浅色/深色/跟随系统、搜索、平台筛选、正式 GitHub Releases 的下载与历史版本、更新日志及已核实的截图。

## 数据和自动更新

- `tools/sync_catalog.py` 使用 GitHub 公共 API 扫描 cxcboss 本人的非 fork **公开**仓库。过滤草稿、预发行、无实际安装包的发布，按实际发布日排序。应用名、简述、图标和已核实的截图来自 `data/apps.json`；未配置的新公开应用若有明确的软件描述和可识别的安装包，也会自动加入目录。
- `data/excluded.json` 列出非应用资源、第三方改版分发等不收录对象。如需要增减，编辑该文件和应用资料。
- 安装包下载使用原公开 Release 的资源地址；不重新托管，不下载大型安装包，不读取私密仓库。
- 通过 GitHub Pages workflow 定期生成目录并发布。生成失败时 workflow 终止，不发布不完整目录。
- 本地预览：`python3 -m http.server 8080`。手动更新目录：`GH_TOKEN="$(gh auth token)" python3 tools/sync_catalog.py`。
- 无官方截图时不伪造。在 `data/apps.json` 为应用添加已核实的产品截图路径即可展示。自动收录应用使用字母图标占位。

未经确认不得将私有软件或第三方文件分发。正式版本的更新日志以原 Release 为准。
