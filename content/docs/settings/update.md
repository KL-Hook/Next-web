在 [QT-Hook Releases](https://github.com/KL-Hook/QT-Hook/releases) 查看公开版本。桌面应用采用手动更新，下载引擎与媒体工具单独维护。

## 选择版本

1. 在发布列表中找到正式版，阅读变更说明。标有 Pre-release 的版本用于测试。
2. 展开 Assets，按[系统和处理器架构](/docs/features/install)选择安装包。Source code 是源码压缩包，不能直接安装。
3. 如果没有公开版本或缺少对应平台的附件，请等待发布。Git 标签并不代表安装包已经公开。

## 安装前后

等正在下载或合并的任务结束，记下保存目录。若已启用关闭时隐藏，请从[系统托盘](/docs/settings/startup)退出，再按发布说明安装。使用 AppImage 时，关闭正在运行的版本，换用新文件并检查启动快捷方式。

重新打开应用，确认保存目录和队列状态，再手动开始下载。遇到问题时，请在 [Issues](https://github.com/KL-Hook/QT-Hook/issues) 附上系统、架构、安装包文件名和复现步骤，不要上传 Cookie 或看板凭据。

## 只需更新下载工具？

如果单个站点突然无法解析，先检查 [yt-dlp](/docs/dependencies/yt-dlp)；视频能下载但无法合并时，检查 [FFmpeg 和 FFprobe](/docs/dependencies/ffmpeg)。系统安装的工具请通过原安装渠道更新，再回到「依赖」重新检测。
