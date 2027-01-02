桌面应用采用手动更新，下载引擎（yt-dlp、FFmpeg）与媒体工具单独维护，三者版本互不绑定。

## 升级应用

1. 在 [QT-Hook Releases](https://github.com/KL-Hook/QT-Hook/releases) 找正式版（Pre-release 为测试版），阅读变更说明。
2. 展开 Assets，按[系统与架构](/docs/features/install)选择安装包；Source code 不能直接安装。
3. 没有对应附件时等待发布——Git 标签不等于安装包已公开。

安装前等下载/合并任务结束并记下保存目录；若开启了关闭最小化，先从[托盘](/docs/settings/startup)退出再安装。AppImage 需关闭运行中的旧版本、替换新文件并检查启动快捷方式。重装后确认保存目录与队列状态，再手动开始下载。

## 只更新下载工具

单个站点突然无法解析时先查 [yt-dlp](/docs/dependencies/yt-dlp)；能下载但无法合并时查 [FFmpeg/ffprobe](/docs/dependencies/ffmpeg)。系统安装的工具走原渠道更新，再回「依赖」页重新检测。应用版本与工具版本需分别记录，反馈问题时一并附上。

遇到问题在 [Issues](https://github.com/KL-Hook/QT-Hook/issues) 附上系统、架构、安装包文件名与复现步骤，不要上传 Cookie 或看板凭据。
