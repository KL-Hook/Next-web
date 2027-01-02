除 Bilibili、YouTube、X 之外，其他网站的单条链接直接交给 yt-dlp 通用解析；能识别时同样获得标题、封面、时长和清晰度，并复用队列、限速、暂停与 FFmpeg 合并流程。

## 1. 解析分层

| 层级 | 处理对象 | 行为 |
| --- | --- | --- |
| 专项优化 | [Bilibili](/docs/download/bilibili) | 原生接口优先；仅返回 480P 时 yt-dlp 复核，仍失败整体回退 yt-dlp |
| 站点增强 | [YouTube](/docs/download/youtube)、[X](/docs/download/x) | 签名解密、流合并等专用参数与封面回退 |
| 通用解析 | 其他 yt-dlp 支持的网站 | 单条链接交 yt-dlp，解析出哪些档位就展示哪些 |
| 通用列表 | 其他网站的播放列表/多视频页 | 通过 yt-dlp 列表接口读取并弹出选集窗口 |

支持站点以当前安装的 yt-dlp 版本和[官方支持列表](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md)为准；应用不内置静态名单，更新 yt-dlp 即可获得新支持或修复，见 [yt-dlp 依赖](/docs/dependencies/yt-dlp)。

## 2. 添加链接

1. 复制完整的 `http(s)://` 页面地址，不要把账号密码写进 URL，也不要使用短链跳转后的中间地址。
2. 选择输出类型、格式和画质上限后粘贴链接点「添加」。
3. 出现选集窗口时核对标题并勾选；单条视频直接进入任务卡。
4. 清晰度探测结束后点「开始下载」。

> [!NOTE]
> 能加入队列不代表一定能下载。网站改版、需要登录、地区限制或 DRM 加密时仍可能解析失败；应用不会绕过 DRM 或付费墙。

## 3. 解析失败排查

| 现象 | 常见原因 | 尝试 |
| --- | --- | --- |
| 添加后解析失败 | yt-dlp 无该站提取器或页面改版 | 更新 yt-dlp，确认浏览器能正常播放 |
| 需要登录/Cookie | 内容仅登录用户可见 | 配置[浏览器 Cookie 或 Cookie 文件](/docs/download/cookie) |
| 只有默认画质 | 仅提供合并流，或未登录不返回高清 | 登录后重新获取清晰度，或选「最佳画质」 |
| 播放列表为空 | 列表需登录、已删除或无可下载条目 | 核对账号权限与链接类型，检查网络和[代理](/docs/settings/proxy) |
| 合并不成功 | 缺 FFmpeg 或磁盘空间不足 | 在[依赖](/docs/dependencies/ffmpeg)确认 FFmpeg，清理保存目录 |

## 4. 网站支持度判断

- 标准 HTML5 视频、MP4 直链、未加密 HLS（M3U8）或 DASH（MPD）：成功率高；
- 使用 DPlayer、ArtPlayer、Video.js、HLS.js 等常见播放器的站点通常可被识别；
- JavaScript 动态加载、自定义加密播放器、专用 App 或 DRM：通用解析可能无法处理。

某类站点长期表现不佳时，先用命令行验证 yt-dlp 能否解析，再决定是否像 B 站一样增加专项逻辑。

---

B 站专项的完整分层见 [B 站接口与解析](/docs/internals/bilibili-api)。
