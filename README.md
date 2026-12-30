# 应用下载中心

陈信成的独立软件目录：[在线访问](https://cxcboss.github.io/home/)。页面分为应用目录和完整更新时间线，支持手机、平板和电脑、自动跟随系统深浅色和系统语言（中、英、日、韩、法、德）、按平台分类及搜索、月份导航、日期跳转及应用筛选、正式 GitHub Releases 的下载、历史版本、更新日志及已核实的截图。

## 数据和自动更新

- `tools/sync_catalog.py` 使用 GitHub 公共 API 扫描 cxcboss 本人的非 fork **公开**仓库。过滤草稿、预发行、无实际安装包的发布，按实际发布日排序。应用名、简述、图标和已核实的截图来自 `data/apps.json`；未配置的新公开应用若有明确的软件描述和可识别的安装包，也会自动加入目录。
- `data/excluded.json` 列出非应用资源、第三方改版分发等不收录对象。如需要增减，编辑该文件和应用资料。
- 安装包下载使用原公开 Release 的资源地址；不重新托管，不下载大型安装包，不读取私密仓库。
- 通过 GitHub Pages workflow 每30分钟生成目录，只有新版本或目录发生变化时才重新发布。生成失败时 workflow 终止，不发布不完整目录。
- 本地预览：`python3 -m http.server 8080`。手动更新目录：`GH_TOKEN="$(gh auth token)" python3 tools/sync_catalog.py`。
- 无官方截图时不伪造。在 `data/apps.json` 为应用添加已核实的产品截图路径即可展示。现有应用的图标均来自其源图标资源或真实构建包；Android 自适应图标按原始前景与背景合成，网页应用按原图标生成器还原。自动收录的新应用尚无可确认图标时使用名称字母占位。

未经确认不得将私有软件或第三方文件分发。正式版本的更新日志以原 Release 为准，其他语言页面明确标记原文，避免自动翻译误改原文。

## VideoDock 视频下载台

导航的“视频下载”直达 [VideoDock](https://cxcboss.github.io/home/data/video-downloader/)。前端镜像位于 `data/video-downloader/`，由现有 Pages workflow 一起部署；本机引擎、测试和项目文档维护于 [youtube-downloader](https://github.com/cxcboss/youtube-downloader)。更新下载工具时同步复制该仓库 `public/` 的页面资源到此目录即可。GitHub Pages 不执行解析后端；应用中心不改变已有正式发行包的自动收录与下载地址。
