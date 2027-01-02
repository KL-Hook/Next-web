QT-Hook 提供 Windows、macOS、Linux 桌面安装包，按系统与处理器架构选择。只想运行应用，无需安装 Rust、Node 或其他开发工具；下载引擎与 FFmpeg 在应用内单独管理。

## 选择安装包

在 [QT-Hook Releases](https://github.com/KL-Hook/QT-Hook/releases) 展开 Assets，按平台选择：

| 系统 | 安装包 | 架构 |
| --- | --- | --- |
| Windows | NSIS `.exe`、MSI | x86_64 |
| macOS | `.dmg` | Apple 芯片（aarch64）/ Intel（x86_64） |
| Linux | `.deb`、`.rpm`、AppImage | x86_64 / aarch64（以实际附件为准） |

`Source code` 是源码压缩包，不能直接安装；标 Pre-release 的为测试版。没有对应平台附件时等待发布，Git 标签不代表安装包已公开。

## 安装与首次启动

1. 安装前关闭正在运行的旧版本；AppImage 需赋予可执行权限后运行。
2. Windows 若提示 SmartScreen，核对发布者后选择「仍要运行」；macOS 首次打开若被拦截，在「系统设置 → 隐私与安全性」中允许。
3. 首次启动后在「依赖」页确认 yt-dlp 与 FFmpeg 状态（未安装时按提示下载托管版，见 [yt-dlp](/docs/dependencies/tools)、[FFmpeg](/docs/dependencies/tools)）。
4. 在「下载设置」选择可写的保存目录。

应用标识为 `top.hook`；安装路径、版本与数据目录可在「设置 → 概览」查看。macOS 安装包不包含分发签名与公证，首次运行的安全提示属正常现象。

## 升级与卸载

- 升级前等下载/合并任务结束，从[托盘](/docs/settings/language)退出后覆盖安装；AppImage 直接替换文件并检查快捷方式。
- 卸载会移除程序；个人数据（设置、下载任务、统计、配对凭据）保留在系统数据目录，需要时按[数据与隐私](/docs/settings/data)手动清理。
- 问题反馈附系统、架构、安装包文件名与复现步骤，不要包含 Cookie 或看板凭据。

源码构建与开发环境见 [Windows](/docs/development/desktop)、[macOS](/docs/development/desktop)、[Linux](/docs/development/desktop)。
