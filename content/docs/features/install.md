QT-Hook 在本机运行。下载视频、提取音频或查看电脑负载都不需要搭建网站。

## 下载安装包

打开 [QT-Hook Releases](https://github.com/KL-Hook/QT-Hook/releases)，展开正式版的 **Assets**。请以实际附件为准；如果还没有公开安装包，可等待发布或按下表从源码运行。

| 系统 | 安装包 | 如何选择 | 从源码运行 |
| --- | --- | --- | --- |
| Windows x64 | `.exe`、`.msi` | 一般使用 EXE 安装向导；需要 Windows Installer 时选 MSI | [Windows](/docs/development/windows) |
| Linux x64 | `.deb`、`.rpm`、`.AppImage` | Debian、Ubuntu 选 DEB，Fedora 选 RPM；直接运行 AppImage 前需允许执行 | [Linux](/docs/development/linux) |
| macOS Apple 芯片 | `.dmg` | 在「关于本机」确认芯片类型，打开磁盘映像并将应用拖入「应用程序」 | [macOS](/docs/development/macos) |

Windows 需要 WebView2 Runtime，Linux 需要 GTK 3 和 WebKitGTK 4.1。若系统提示缺少运行库，请按平台指南检查。不要把源码压缩包当成安装包，也不要为运行未知来源的文件关闭系统安全检查。

## 首次启动

- **下载视频**：打开「依赖」，安装或选择 [yt-dlp](/docs/dependencies/yt-dlp) 和 [FFmpeg](/docs/dependencies/ffmpeg)。回到「下载」，粘贴有权保存的视频链接，点击「添加」。选好画质、格式和保存目录后，点击「开始下载」。
- **提取音频**：添加链接后切换到[音频模式](/docs/download/audio)，确认输出格式再开始。
- **查看负载**：无需安装下载工具。在「资源」启用监控，等待一个采样周期。要记录应用时长，还需在「应用」中单独开启[应用使用统计](/docs/monitor/desktop)。

## 下次启动与升级

重启后队列默认暂停，点击「开始下载」继续；单独暂停的任务需要单独恢复。详见[下载队列](/docs/download/queue)。替换安装包前请先退出应用，具体步骤见[手动更新](/docs/settings/update)。
