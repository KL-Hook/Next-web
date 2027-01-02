---
title: 浏览器 Cookie 登录与多开排查
---

QT-Hook 的 B 站认证由浏览器 Cookie、yt-dlp、B 站接口与本地缓存共同完成。遇到「网页已登录但应用提示未获取到 Cookie」，按下面顺序排查。完整机制见 [Cookie 认证机制](/docs/internals/download-auth)。

## 1. 浏览器与 profile

应用读取当前系统用户下的浏览器 profile，且该用户需有 Cookie 数据库读取权限。常见路径：

| 浏览器 | Linux 默认 profile |
| --- | --- |
| Chrome | `~/.config/google-chrome/Default` |
| Edge | `~/.config/microsoft-edge/Default` |

列表中没有目标 profile 时，先在浏览器中创建过该 profile。

## 2. Linux 密钥环 selector

Linux 上 Chromium 的 Cookie 由系统密钥环解密。Chrome/Edge 使用 GNOME/Libsecret 时，yt-dlp 需要显式 selector：

```text
chrome+gnomekeyring:/path/to/google-chrome/Default
edge+gnomekeyring:/path/to/microsoft-edge/Default
```

不要把 `chrome+gnomekeyring` 改成普通 `chrome`，否则可能选中错误的 `BASICTEXT` keyring，报 `cannot decrypt v11 cookies` 或 `no key found`。macOS、Windows、Firefox 使用各自平台 selector，不要套用 Linux 的 `gnomekeyring`。

## 3. 关闭浏览器与数据库锁

导出前建议完全退出 Chrome/Edge。浏览器运行时 Cookie 数据库可能被占用，yt-dlp 无法复制数据库；应用会把「数据库无法复制」与「Cookie 无法解密」区分为不同提示。

## 4. B 站登录字段

应用不保存 Cookie 原文，只过滤 `bilibili.com` 域并检查三个字段：

| 字段 | 作用 |
| --- | --- |
| `SESSDATA` | 登录会话 |
| `bili_jct` | CSRF 令牌 |
| `DedeUserID` | 账号 ID |

Cookie 过期前 5 分钟视为即将失效并重新导出。浏览器中确有登录 Cookie 但应用仍提示未登录时，先刷新应用缓存，再确认运行的不是旧版本进程。

## 5. 缓存与 selector

缓存键包含浏览器、keyring 与 profile，`+gnomekeyring` 是 selector 的有效组成部分。应用会剥离 keyring 后缀定位浏览器数据库，同时保留完整 selector 供 yt-dlp 导出。**不要手工修改缓存文件**；重新选择 profile 或重启应用即会按新 selector 导出。

## 6. 清晰度与回退

Cookie 导出成功只代表认证材料可用，不保证能拿到所有高分辨率。应用按接口返回的格式、账号权限和视频限制判断清晰度；低于或等于 480P 时保留登录/权限提示，并按配置走 yt-dlp 回退。

## 7. 多开问题

桌面端通过 `tauri-plugin-single-instance` 保证只有一个主实例：首次启动创建锁，后续启动不新建窗口，而是取消最小化、聚焦已有窗口（窗口隐藏到托盘时同样唤回）。升级后仍多开时，确认启动的是同一个新版本二进制，关闭旧进程后再连续启动两次验证。

## 8. 安全

不要在工单、日志、截图或聊天中粘贴：Cookie 原文、`SESSDATA`/`bili_jct` 的值、浏览器加密密钥、含完整 Cookie 的请求头。排查时只需提供浏览器名称、profile 路径是否存在、导出是否成功、Cookie 行数与必要字段名称是否存在。
