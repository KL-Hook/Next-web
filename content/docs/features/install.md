QT-Hook 在本机运行。下载视频、提取音频或查看电脑负载都不需要搭建网站。

## 下载安装包

打开 [QT-Hook Releases](https://github.com/KL-Hook/QT-Hook/releases)，展开公开版本的 **Assets**。下表是 v0.1.2 工作流计划生成的安装包，不代表已经公开；下载时以所选版本的实际附件为准。缺少对应架构或没有公开安装包时，可按平台指南从源码运行。

| 系统 | 安装包 | 如何选择 | 从源码运行 |
| --- | --- | --- | --- |
| Windows x64 | `.exe`、`.msi` | 一般选 EXE，按需使用 MSI | [Windows](/docs/development/windows) |
| Linux x64 | `.deb`、`.rpm`、`.AppImage` | Debian、Ubuntu 选 DEB，Fedora 选 RPM；运行 AppImage 前需允许执行 | [Linux](/docs/development/linux) |
| macOS ARM64 | `.dmg` | 在「关于本机」确认使用 Apple 芯片 | [macOS](/docs/development/macos) |

该工作流不生成 Windows ARM64、Linux ARM64、Intel Mac 的安装包，也不生成 Windows 免安装 ZIP。GitHub 自动生成的 **Source code** 压缩包不是安装包。

Ubuntu 请下载对应架构的 DEB。如果当前应用中心支持打开本地 DEB，可以通过图形界面安装；否则在下载目录执行 `sudo apt install ./<实际文件名>.deb`（将 `<实际文件名>` 替换为下载的文件名主体）。装好后从应用菜单打开 QT-Hook。DEB 随包提供英文应用说明，但本地安装界面是否显示完整说明取决于应用中心版本。

Windows 需要 WebView2 Runtime，Linux 需要 GTK 3 和 WebKitGTK 4.1。若系统提示缺少运行库，请按平台指南检查。不要把源码压缩包当成安装包，也不要为运行未知来源的文件关闭系统安全检查。

## 首次启动

- **下载视频**：打开「依赖」，安装或选择 [yt-dlp](/docs/dependencies/yt-dlp) 和 [FFmpeg](/docs/dependencies/ffmpeg)。回到「下载」，粘贴有权保存的视频链接，点击「添加」。选好画质、格式和保存目录后，点击「开始下载」。
- **提取音频**：添加链接后切换到[音频模式](/docs/download/audio)，确认输出格式再开始。
- **查看负载**：无需安装下载工具。在「资源」启用监控，等待一个采样周期。要记录应用时长，还需在「应用」中单独开启[应用使用统计](/docs/monitor/desktop)。

## 下次启动与升级

重启后队列默认暂停，点击「开始下载」继续；单独暂停的任务需要单独恢复。详见[下载队列](/docs/download/queue)。替换安装包前请先退出应用，具体步骤见[手动更新](/docs/settings/update)。
