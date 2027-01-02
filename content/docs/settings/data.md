QT-Hook 以本机运行为主：下载、监控和应用统计数据默认只存当前电脑，只有主动开启「上传共享」并配对后，最新样本才会发送到已配置的远程看板。应用与下载引擎采用手动更新，三者版本互不绑定。

## 升级应用

1. 在 [QT-Hook Releases](https://github.com/KL-Hook/QT-Hook/releases) 找正式版（Pre-release 为测试版），阅读变更说明。
2. 展开 Assets，按[系统与架构](/docs/features/install)选择安装包；Source code 不能直接安装。
3. 没有对应附件时等待发布——Git 标签不等于安装包已公开。

安装前等下载/合并任务结束并记下保存目录；若开启了关闭最小化，先从[托盘](/docs/settings/language)退出再安装。AppImage 需关闭运行中的旧版本、替换新文件并检查启动快捷方式。重装后确认保存目录与队列状态，再手动开始下载。

下载引擎（yt-dlp、FFmpeg）的安装与更新见[yt-dlp 与 FFmpeg](/docs/dependencies/tools)。遇到问题在 [Issues](https://github.com/KL-Hook/QT-Hook/issues) 附上系统、架构、安装包文件名与复现步骤，不要上传 Cookie 或看板凭据。

## 本机数据

```agent-relay local-data
```

| 数据 | 位置（Linux 默认） | 说明 |
| --- | --- | --- |
| 应用设置 | `~/.config/qt-hook-desktop/settings.json` | 语言、主题、托盘、代理、监控与统计开关 |
| 下载认证 | 应用配置目录 `download-auth.json` | Cookie 来源模式、浏览器/profile、TTL；含敏感凭据 |
| 下载任务 | 应用数据目录 `download-tasks.json` | 链接、目录、限速、状态与上次进度，供重启恢复 |
| 下载完成记录 | 应用数据目录 `downloads.json` | 后台记录与结果；当前无历史浏览入口，成品在保存目录 |
| 应用使用统计 | `~/.local/share/qt-hook-desktop/app-usage.json` | 最近 62 天时长与排除列表，开启统计后才产生 |
| 看板配置 | `~/.local/share/qt-hook-desktop/dashboard.json` | 直连/共享状态与设备配对凭据 |
| 工具与封面 | 数据目录 `tools/`、`qt-hook/covers/` | 托管的 yt-dlp/FFmpeg 与应用图标缓存 |
| 资源采样历史 | 仅内存 | 退出即丢失，不落盘 |
| Cookie 临时文件 | 系统临时目录 `qt-hook-cookies/` | 浏览器读取模式导出的 Netscape 文件；关闭来源不会删除外部文件 |

Windows/macOS 使用各自的配置与数据目录，可在「设置 → 概览」查看实际路径。`dashboard.json` 与 `download-auth.json` 含凭据，不要公开或上传。

## 隐私边界

应用使用统计默认关闭，在「应用」页手动开启：

- 只记录应用运行时长、显示名称、标识与图标缩略图；
- 不记录窗口标题、命令行参数、键盘输入、文件路径或屏幕内容；
- 本机保留 62 天，可手动清空（不可撤销）；
- 排除列表中的应用不累计、不同步到看板。

## 联网时机

| 行为 | 联网时机 |
| --- | --- |
| 解析与下载 | 添加链接、探测清晰度、下载媒体和依赖时访问视频网站与 GitHub |
| 应用更新 | 在浏览器查看 GitHub Releases、手动获取安装包 |
| 下载工具更新 | 「依赖」页检查/安装 yt-dlp、FFmpeg 时访问其发布源 |
| 上传共享 | 配对后按 5/10/30 秒间隔上报最新样本 |
| 本机直连 | 经命名管道/Unix Socket 与同用户的本机开发服务通信 |

关闭监控不会停止已开启的共享；要停止上传请关闭「上传共享」并保存，或在桌面端「解除配对」。

## 备份与清理

- **备份**：退出应用后复制 `settings.json`；`dashboard.json`、`download-auth.json` 含凭据，不建议随备份公开。
- **换电脑**：重装应用与工具、按需复制成品；在新设备重新登录网站并单独配对看板，不要复制凭据。
- **彻底退出**：关窗可能只是隐藏到托盘，先从[托盘菜单](/docs/settings/language)退出再操作数据文件。
- **Cookie 安全**：等同登录凭据，不要放进截图、日志、仓库或反馈；怀疑泄露立刻到对应网站注销会话。

各文件字段与服务端数据库表结构见[本地数据模型](/docs/internals/data-model)。
