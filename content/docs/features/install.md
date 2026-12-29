QT-Hook 在本机运行。下载视频、提取音频或查看电脑负载都不需要搭建网站。

## 下载安装包

打开 [QT-Hook Releases](https://github.com/KL-Hook/QT-Hook/releases)，展开正式版的 **Assets**。请以实际附件为准；如果还没有公开安装包，可等待发布或按下表从源码运行。

| 系统 | 安装包 | 如何选择 | 从源码运行 |
| --- | --- | --- | --- |
| Windows x64 | 安装版 `.exe`、`.msi`；免安装 `.zip` | 安装版一般选 EXE；不想安装时选文件名含 `windows-x64-portable` 的 ZIP | [Windows](/docs/development/windows) |
| Windows ARM64 | `.exe` | 选择文件名标有 `arm64` 的安装包 | [Windows](/docs/development/windows) |
| Linux x64 | `.deb`、`.rpm`、`.AppImage` | Debian、Ubuntu 选 DEB，Fedora 选 RPM；直接运行 AppImage 前需允许执行 | [Linux](/docs/development/linux) |
| Linux ARM64 | `.deb` | Debian、Ubuntu 选择 `arm64.deb`，不要下载 `amd64.deb` | [Linux](/docs/development/linux) |
| macOS | `.dmg` | 在「关于本机」确认芯片：Apple 芯片选 `aarch64`，Intel 芯片选 `x64` | [macOS](/docs/development/macos) |

后续版本的 Windows EXE 和 MSI 安装向导仅提供简体中文，以发行页实际附件为准。Windows x64 免安装版需先解压，再运行 `qt-hook.exe`。它仍需 WebView2 Runtime，设置仍保存在本机用户目录，不随 ZIP 移动。

Ubuntu 请下载对应架构的 DEB。如果当前应用中心支持打开本地 DEB，可以通过图形界面安装；否则在下载目录执行 `sudo apt install ./<实际文件名>.deb`（将 `<实际文件名>` 替换为下载的文件名主体）。装好后从应用菜单打开 QT-Hook。DEB 随包提供英文应用说明，但本地安装界面是否显示完整说明取决于应用中心版本。

Windows 需要 WebView2 Runtime，Linux 需要 GTK 3 和 WebKitGTK 4.1。若系统提示缺少运行库，请按平台指南检查。不要把源码压缩包当成安装包，也不要为运行未知来源的文件关闭系统安全检查。

## 首次启动

- **下载视频**：打开「依赖」，安装或选择 [yt-dlp](/docs/dependencies/yt-dlp) 和 [FFmpeg](/docs/dependencies/ffmpeg)。回到「下载」，粘贴有权保存的视频链接，点击「添加」。选好画质、格式和保存目录后，点击「开始下载」。
- **提取音频**：添加链接后切换到[音频模式](/docs/download/audio)，确认输出格式再开始。
- **查看负载**：无需安装下载工具。在「资源」启用监控，等待一个采样周期。要记录应用时长，还需在「应用」中单独开启[应用使用统计](/docs/monitor/desktop)。

## 下次启动与升级

重启后队列默认暂停，点击「开始下载」继续；单独暂停的任务需要单独恢复。详见[下载队列](/docs/download/queue)。替换安装包前请先退出应用，具体步骤见[手动更新](/docs/settings/update)。
