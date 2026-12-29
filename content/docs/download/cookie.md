---
title: 浏览器 Cookie 登录与多开排查
---

QT-Hook 的 B 站下载认证由浏览器 Cookie、yt-dlp、B 站接口和本地缓存共同完成。遇到“网页已登录但应用提示未获取到 Cookie”时，按下面顺序排查。

## 1. 浏览器与 profile

应用读取的是当前系统用户下的浏览器 profile。Chrome Default profile 通常位于：

```text
~/.config/google-chrome/Default
```

Edge Default profile 通常位于：

```text
~/.config/microsoft-edge/Default
```

应用列表中没有目标 profile 时，先确认浏览器已经创建过该 profile，并且当前用户有权限读取 Cookie 数据库。

## 2. Linux 密钥环

Linux Chromium Cookie 使用系统密钥环解密。若 Chrome 使用 GNOME/Libsecret，应用会调用 yt-dlp 的显式 selector：

```text
chrome+gnomekeyring:/path/to/google-chrome/Default
```

Edge 的格式为：

```text
edge+gnomekeyring:/path/to/microsoft-edge/Default
```

不要把 `chrome+gnomekeyring` 改成普通的 `chrome`，否则 yt-dlp 可能自动选择错误的 `BASICTEXT` keyring，并报 `cannot decrypt v11 cookies` 或 `no key found`。

macOS、Windows、Firefox 使用各自平台支持的 selector，不要套用 Linux 的 `gnomekeyring`。

## 3. 浏览器退出与数据库锁

开始导出前建议完全退出 Chrome/Edge。浏览器仍运行时，Cookie 数据库可能被占用，导致 yt-dlp 无法复制数据库。应用会把“数据库无法复制”与“Cookie 无法解密”区分提示。

## 4. B 站登录字段

应用不会记录 Cookie 原文，只检查过滤到 `bilibili.com` 域后的必要字段：

- `SESSDATA`
- `bili_jct`
- `DedeUserID`

Cookie 过期前五分钟会被视为即将失效并重新导出。若浏览器中有登录 Cookie，但应用仍提示未登录，优先刷新应用 Cookie 缓存，再检查是否运行的是旧版本进程。

## 5. 缓存与 selector

Cookie 缓存键包含浏览器、keyring 和 profile。Linux selector 中的 `+gnomekeyring` 是有效格式的一部分，缓存检查也必须兼容它。应用会剥离 keyring 后缀来定位浏览器数据库，同时保留完整 selector 用于 yt-dlp 导出。

因此不建议手工修改缓存文件。直接重新选择浏览器 profile 或重启应用即可触发新 selector 的导出。

## 6. 清晰度与回退

Cookie 导出成功只说明认证材料可用，不代表所有视频都能获得高分辨率。应用还会根据接口返回的格式、账号权限和视频限制判断可用清晰度。低于或等于 480P 时会保留登录/权限提示，并按配置执行 yt-dlp 回退链路。

## 7. 多开问题

Tauri 2 默认允许多个应用进程同时启动。QT-Hook 通过 `tauri-plugin-single-instance` 保证桌面端只有一个主实例：

- 第一次启动创建主实例；
- 后续启动不再创建第二个窗口；
- 已有主窗口会取消最小化、显示并获得焦点；
- 窗口隐藏到托盘时，重复启动仍会唤回原窗口。

如果升级后仍出现多开，先确认启动的是同一个新版本二进制，并关闭旧进程后再测试连续启动。

## 8. 安全注意事项

不要在工单、日志、截图或聊天中粘贴以下内容：

- Cookie 原文；
- `SESSDATA`、`bili_jct` 的值；
- 浏览器加密密钥；
- 包含完整 Cookie 的请求头。

排查时只需要记录浏览器名称、profile 路径是否存在、导出是否成功、Cookie 行数和必要字段名称是否存在。
