---
title: 从“未获取到 Cookie”到单实例：QT-Hook 一次桌面认证与启动排查
summary: 记录 QT-Hook 在 Linux 上读取 Chrome 登录 Cookie 失败，以及 Tauri 2 应用多开问题的定位、修复和验证过程。
publishedAt: "2026-12-29"
category: 工程实践
tags: [Tauri 2, Rust, yt-dlp, Cookie, GNOME Keyring, 单实例]
icon: Tauri_Icon
featured: true
---

桌面应用里有两类问题很容易被误判：一类是“浏览器明明登录了，应用却说没有 Cookie”；另一类是“我只点了一次图标，为什么出现了两个窗口”。这次 QT-Hook 同时遇到了它们。前者涉及 Chromium Cookie 的加密存储和 yt-dlp 的浏览器读取参数，后者则是 Tauri 2 没有默认启用单实例约束。

## 先区分现象和根因

用户看到的是：

- B 站网页已经登录，QT-Hook 却提示“未获取到 B 站登录 Cookie”；
- 重试或重新打开应用后，可能出现多个 QT-Hook 进程和多个窗口。

但这不意味着 B 站登录失效，也不意味着窗口状态代码本身一定有问题。排查时要分别验证 Cookie 解密、Cookie 过滤、登录状态判断、缓存，以及应用启动策略。

## Cookie 失败的第一层原因：Linux 密钥环选错了

Chrome 的 Cookie 数据库不是明文文件。Linux Chromium 浏览器通常把加密密钥交给系统密钥环保存，而 Chrome 的启动参数和桌面环境决定了它实际使用的是哪一个 keyring。

本机 Chrome 使用 GNOME/Libsecret。旧调用只传递了普通浏览器选择器，yt-dlp 自动选择成 `BASICTEXT`，于是无法解密 Chromium v11 Cookie，典型错误是：

```text
cannot decrypt v11 cookies: no key found
```

应用没有重新实现 Chrome 解密器，而是采用 yt-dlp 官方支持的浏览器选择器格式，明确告诉 yt-dlp 使用 GNOME Keyring：

```text
chrome+gnomekeyring:/home/user/.config/google-chrome/Default
```

Edge 使用同样的规则，只替换浏览器名和配置文件路径：

```text
edge+gnomekeyring:/home/user/.config/microsoft-edge/Default
```

这样 Cookie 解密、浏览器数据库复制和 Netscape 文件导出都继续由 yt-dlp 负责，QT-Hook 只负责选择 profile、过滤 B 站域名和判断登录状态。

## Cookie 失败的第二层原因：缓存不认识 keyring 后缀

加入 `+gnomekeyring` 后，导出本身已经成功，但缓存失效检测仍按旧格式处理选择器：

```text
chrome:/path/to/profile
```

新格式的冒号前变成了 `chrome+gnomekeyring`。如果直接把这段内容解析成浏览器名称，应用就无法找到 Chrome 的 Cookie 数据库，也无法判断数据库是否比缓存更新。结果是旧的匿名缓存可能被继续使用，界面仍然显示“未获取到登录 Cookie”。

修复方式很小但必须同时完成：缓存检测先按冒号分割，再从浏览器名中剥离 `+gnomekeyring`，最后用 `chrome` 或 `edge` 解析 Cookie 数据库路径。这个步骤保证了“新 selector 能解密”和“旧缓存会正确失效”两条链路一致。

## 登录状态为什么只检查三个字段

B 站登录判断不应把所有 Cookie 都当成登录凭据，也不应把 Cookie 原文写入日志。QT-Hook 只在过滤后的 B 站 Cookie 文件中检查三个必要字段：

- `SESSDATA`
- `bili_jct`
- `DedeUserID`

同时会检查 Cookie 是否为空、是否过期，并保留五分钟的过期缓冲。测试时只统计字段名称和行数，不输出 Cookie 值、密钥或完整请求头。

## 第二个问题：Tauri 2 默认不会阻止多开

Tauri 2 的 `Builder` 默认允许每次启动都创建新进程。系统启动器、重复点击图标、开机自启和手动启动同时发生时，就可能出现多个 QT-Hook 实例。窗口关闭时隐藏到托盘也会让用户误以为应用已经退出，从而再次启动第二个实例。

解决方案不是在窗口层“猜测是否已经运行”，而是在应用最早的构建阶段注册 `tauri-plugin-single-instance`：

```rust
let builder = tauri::Builder::default();

#[cfg(desktop)]
let builder = builder.plugin(tauri_plugin_single_instance::init(
    |app, _argv, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    },
));
```

第一次启动获得单实例锁；后续启动不会继续创建第二个应用窗口，而是把参数和工作目录交给已有实例，并执行聚焦主窗口的回调。这个插件必须在应用构建前注册，不能等窗口创建后再处理。

## 验证顺序

这次修复后的验证顺序如下：

1. 检查 Chrome 或 Edge 登录的是当前操作系统用户和目标 profile。
2. 完全退出浏览器，避免 Cookie 数据库仍被占用。
3. 通过托管 yt-dlp 使用 `+gnomekeyring` 导出 Cookie。
4. 只统计 B 站 Cookie 行数和三个关键字段是否存在，不打印敏感值。
5. 清理或刷新旧 Cookie 缓存，重新执行视频清晰度探测。
6. 构建并启动最新 QT-Hook，连续启动两次，确认只有一个进程和一个主窗口。
7. 点击关闭窗口，按托盘设置确认是隐藏到托盘还是退出应用。

Rust workspace 检查、下载库单元测试和前端 release 构建通过后，才能把命令行证据和桌面行为合并判断。单独看到“浏览器已登录”或“应用能启动”都不足以证明完整链路正确。

## 经验总结

这次问题的关键不是增加更多兜底代码，而是让每一层都使用同一种真实状态：

- Cookie 解密交给 yt-dlp，不维护重复的浏览器解密实现；
- selector 明确表达浏览器、keyring 和 profile；
- 缓存解析兼容 selector 的完整格式；
- 登录判断只保留必要的无敏感证据；
- 单实例约束放在 Tauri 启动阶段，而不是窗口事件之后。

遇到类似问题时，先确认“导出失败”“过滤为空”“缓存过期判断错误”还是“桌面启动了多个进程”，再决定修复哪一层，能避免把登录问题误修成 UI 问题。
