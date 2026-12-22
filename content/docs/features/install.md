QT-Hook 桌面应用负责视频解析、下载、资源监控和应用使用统计。网站和博客只用于查阅手册与查看已接入设备的数据，单独打开网站不会启动这些任务。

## 下载安装包

安装包发布在 [QT-Hook Releases](https://github.com/KL-Hook/QT-Hook/releases)，稳定版标签以 `dioxus-v` 开头。每次发布附带 `SHA256SUMS`，下载后可以核对文件完整性。

| 系统 | 安装包 | 适用场景 |
| --- | --- | --- |
| Windows | `windows_x64_setup.exe` | 普通安装，生成开始菜单和卸载入口，个人用户推荐 |
| Windows | `windows_x64.msi` | 企业统一推送，支持系统标准卸载和修复 |
| Windows | `windows_x64_portable.exe` | 免安装直接运行，适合放在 U 盘或临时环境 |
| Linux | `linux_amd64.deb` | Debian、Ubuntu 等 |
| Linux | `linux_x86_64.rpm` | Fedora、openSUSE 等 |
| Linux | `linux_x86_64.AppImage` | 免安装，添加执行权限后直接运行 |
| macOS | `macos_arm64.dmg` | Apple 芯片 |
| macOS | `macos_x64.dmg` | Intel 芯片 |

拿不准处理器架构时，先看发布页说明；已安装的用户可以在「设置 → 概览 → 运行平台」核对当前版本和平台。Windows 便携版与安装包共用同一份配置习惯，频繁切换安装方式前先看完[启动与托盘](/docs/settings/startup)。

> [!NOTE]
> Linux 安装包依赖 GTK 3、WebKitGTK 4.1 和托盘运行库。`.deb`、`.rpm` 会尝试声明依赖；使用 AppImage 或精简系统时，若启动提示缺少库，请参考 [Linux 开发环境](/docs/development/linux) 中列出的包名补装运行库，不需要安装编译工具链。

## 首次启动

1. 打开 QT-Hook。窗口默认按 920 × 600 显示，最小可缩放到 560 × 400。Linux 桌面缺少托盘支持时，关闭按钮会直接退出，可以用窗口最小化代替。
2. 左侧栏切换到「依赖」，确认 [yt-dlp](/docs/dependencies/yt-dlp) 和 [FFmpeg](/docs/dependencies/ffmpeg) 已安装并显示「使用中」。只想查看本机资源或应用使用时间时，可以跳过这一步。
3. 按[功能总览](/docs/features/overview)完成第一次下载或启用监控。

应用首次启动不会自动开始下载、监控或应用统计，各项开关默认关闭，需要你手动开启。

## 校验与升级

在 Linux 或 macOS 终端进入下载目录，执行：

```bash
sha256sum -c SHA256SUMS
```

Windows 可以用 PowerShell 核对单个文件：

```powershell
Get-FileHash .\QT-Hook_0.1.0_windows_x64_setup.exe -Algorithm SHA256
```

应用本身不会静默安装新版本。在「设置 → 应用更新」发现新版本后，可在应用内下载并验证匹配的安装包，确认后再安装。若手动前往发布页下载，覆盖安装前先彻底退出 QT-Hook，避免正在合并的视频被占用。升级不会删除已保存的配置、下载历史和应用统计。详见[更新](/docs/settings/update)。

## 系统工具与数据位置

下载功能依赖 yt-dlp 和 FFmpeg，可以在应用内托管安装，也可以使用系统版本。应用设置保存在 `settings.json`，应用统计和看板配对保存在数据目录，具体位置与隐私说明见[数据与隐私](/docs/settings/data)。
