打开 QT-Hook 后用左侧栏切换页面；只看到图标时点窗口左上角「切换侧栏」展开。只想看资源或应用时长，可直接进「资源」「应用」，无需安装下载工具。未安装应用先看[安装指南](/docs/features/install)。

以下截图来自旧版桌面端，工具版本仅供参考；「资源」「应用」右上角齿轮仍可调整各自设置。Web 看板入口为「设置 → 本地直连与上传共享 → 看板连接」，也可从两个监控设置弹窗进入；入口变灰时先保存当前修改。

```agent-relay overview
```

## 认识页面

| 页面 | 用途 | 首次使用 |
| --- | --- | --- |
| 下载 | 链接解析、选集、队列与成品 | 先在「依赖」安装 yt-dlp 与 FFmpeg |
| 资源 | CPU、内存、磁盘、网络实时曲线 | 点「启用监控」 |
| 应用 | 各应用使用时长统计 | 点「启用应用使用统计」 |
| 依赖 | 下载/媒体工具的安装与版本切换 | 首次下载前确认两项「使用中」 |
| 设置 | 语言、主题、托盘、代理、自启、看板连接 | — |

## 下载第一个视频

1. 「依赖」页确认 [yt-dlp](/docs/dependencies/yt-dlp) 与 [FFmpeg](/docs/dependencies/ffmpeg) 显示「使用中」。
2. 「下载 → 下载设置」选择保存目录并保存；需要登录的内容先配 [Cookie](/docs/download/cookie)。
3. 选择「视频」（MP4/MKV）或「音频」（MP3/M4A/Opus）与画质，粘贴链接点「添加」；列表类内容在选集窗口勾选。
4. 点右下角「开始下载」；「等待中」表示已入队未开始。完成后在「已完成」点「打开文件夹」。

![下载页中有 3 个任务正在等待，右下角是「开始下载」按钮](/images/docs/overview/download.png)

详细操作见 [B 站下载](/docs/download/bilibili)、[YouTube](/docs/download/youtube)、[X](/docs/download/x)、[音频提取](/docs/download/audio) 与[支持的网站](/docs/download/sites)；队列行为见[下载队列](/docs/download/queue)。

## 查看资源与应用时长

- **资源**：启用监控后显示「实时」，可切换 1/5/15/30 分钟范围查看曲线，齿轮调整[桌面监控](/docs/monitor/desktop)设置；浏览器查看见 [Web 仪表盘](/docs/monitor/dashboard)。

![资源页选中「1 分」，显示 CPU、内存、磁盘读写与网络收发速率](/images/docs/overview/resources.png)

- **应用**：Linux/Windows/macOS 均支持，统计默认关闭。开启后可按「今天 / 七天 / 月（近 30 天）」查看，右上角搜索应用名，运行中的应用标「运行中」。

![应用页选中「今天」，列表显示使用时长，仍在运行的应用旁标有「运行中」](/images/docs/overview/apps.png)

![依赖页中 yt-dlp 稳定版与 FFmpeg 应用管理版均显示「使用中」](/images/docs/overview/tools.png)

## 常用设置

左下角「设置」中可调整[语言与配色](/docs/settings/language)、[启动与托盘](/docs/settings/startup)、[代理](/docs/settings/proxy)；升级按[手动更新指南](/docs/settings/update)。「设置 → 概览」可查看运行平台、配置文件与数据目录路径，以及「关闭窗口时」是隐藏到托盘还是退出应用；文件用途与隐私说明见[数据与隐私](/docs/settings/data)。
