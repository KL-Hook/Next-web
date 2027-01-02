---
title: 从本地到 hook.top：rsync、阿里云 CDN 与 systemd 部署实录
summary: 本地开发、rsync 同步源码、服务器构建、qt-hook 低权限常驻、Nginx HTTPS 与阿里云 CDN 缓存的完整流程，含看板 SSE 与发布刷新。
publishedAt: "2026-12-26"
category: 部署运维
tags: [rsync, 阿里云, CDN, Nginx, Bun, Next.js, systemd]
icon: Nginx_Icon
featured: false
---

把 Next.js 站点放到自己的服务器，真正卡住人的是三件事：**代码怎么稳定到达、进程怎么常驻、外网怎么安全访问**。现在 hook.top 跑通的方案是：本地 `rsync` 推送源码，服务器用 Bun 构建，`systemd` 以专用低权限用户 `qt-hook` 常驻，Nginx 负责 HTTPS 与反代，阿里云 CDN 承接边缘缓存和回源。

> 早期版本用 Syncthing 实时同步，后来日常发布固定为 rsync + 服务器 `deploy.sh`：过程可控、排除项明确，失败时能看到构建日志。本文记录当前方案。

## 1. 整体拓扑

```text
浏览器 ──HTTPS──> 阿里云 CDN（hook.top）
                    │ HTTPS 回源（HOST=hook.top）
                    ▼
                 源站 Nginx（443，证书 /etc/nginx/ssl/hook.top）
                    │ 127.0.0.1:3000
                    ▼
          systemd：qt-hook 用户 → /usr/local/bin/bun run start
                    │
                    ▼
          /opt/qt-hook/data/dashboard.sqlite（看板与账号）
```

服务器为阿里云 ECS（Ubuntu 26.04，1.7 GB 内存），SSH 仅允许密钥登录，`ssh qt-hook` 以 root 进入。代码目录 `/opt/qt-hook/Next-web`，数据目录放在代码之外的 `/opt/qt-hook/data/`。

## 2. 服务器准备

### 系统级 Bun

服务以 `qt-hook` 用户运行，不能使用 `/root/.bun`——其他用户无法穿越 `/root` 目录。Bun 必须装到系统路径：

```bash
curl -fsSL https://bun.sh/install | BUN_INSTALL=/usr/local/bun bash
ln -sf /usr/local/bun/bin/bun /usr/local/bin/bun
```

### 低权限用户与目录

`deploy.sh` 首次运行会幂等创建 `qt-hook` 系统用户（`--no-create-home`，nologin），并把代码目录属主交给它。SQLite 父目录权限为 `700`、数据库文件 `600`，`.env.local` 同样 `600`。

### 内存与 swap

1.7 GB 内存跑 `next build` 会在 TypeScript 阶段被 OOM Killer 杀掉，日志只有 `Failed to type check.`。服务器已建 4 GB swapfile；构建脚本另设 `NODE_OPTIONS=--max-old-space-size=2048`，并在构建前停掉服务把内存让给构建，失败时自动启动旧版本。

## 3. 环境变量

`.env.local` 不随 rsync 同步，需在服务器单独创建（`600`）。核心变量：

```dotenv
QT_DASHBOARD_SECRET=openssl rand -hex 32 的输出
QT_DASHBOARD_DB=/opt/qt-hook/data/dashboard.sqlite
RESEND_API_KEY=re_开头的邮件密钥
RESEND_FROM=QT-Hook <noreply@hook.top>
SITE_URL=https://hook.top
GITHUB_TOKENS=可选，多个 token 用空白分隔
```

`QT_DASHBOARD_SECRET` 去掉首尾空白后至少 24 字符、至少 10 种不同字符；它同时用于看板设备令牌和网站账号会话的哈希。缺少看板两个变量时接口返回 `404`（功能关闭），不是报错崩溃。

## 4. rsync 推送源码

在本地仓库根目录执行，排除依赖、构建产物、密钥与数据文件：

```bash
rsync -az --delete \
  --exclude node_modules --exclude .next --exclude .git \
  --exclude .env.local --exclude '*.sqlite*' \
  --exclude .stfolder --exclude .stversions --exclude .DS_Store \
  -e ssh ./ qt-hook:/opt/qt-hook/Next-web/
```

`--delete` 会删除服务器上已被本地移除的旧文件——这正是文档合并后需要的行为（旧的手册 Markdown 不会残留）。**执行前确认本地工作区完整**；rsync 覆盖没有版本回滚，重要发布前可先在服务器 `cp -a` 一份旧目录。

## 5. 服务器构建与常驻

推送后在服务器执行：

```bash
ssh qt-hook 'cd /opt/qt-hook/Next-web && bash deploy/deploy.sh'
```

脚本依次完成：校验 `.env.local` → `bun install --frozen-lockfile` → 停服 → 构建（失败自动起旧版）→ 创建/修复 `qt-hook` 用户与 Bun 路径 → `chown` 目录与数据库权限 → `daemon-reload` + 重启 → 最多 30 秒健康检查（15 次探测 `systemctl is-active` 与 `curl /`）。

systemd 单元（仓库内 `deploy/systemd/qt-hook.service`，改后必须手工复制到 `/etc/systemd/system/`，仓库文件不会自动生效）：

```ini
[Service]
User=qt-hook
Group=qt-hook
WorkingDirectory=/opt/qt-hook/Next-web
EnvironmentFile=/opt/qt-hook/Next-web/.env.local
Environment=PATH=/usr/local/bin:/usr/local/sbin:/usr/bin:/usr/sbin:/bin
ExecStart=/usr/local/bin/bun run start -- -H 127.0.0.1
Restart=always
RestartSec=3
```

单元还设置了 `TimeoutStopSec=10` 与 `KillMode=mixed`：看板 SSE 长连接会让默认的 SIGTERM 等待拖到 90 秒超时失败，缩短停止时间并只杀主进程可正常重启。

## 6. Nginx 与 HTTPS

源站只监听回环 3000，Nginx 对外提供 443。证书（hook.top 与 www，免费证书约 90 天有效）放在 `/etc/nginx/ssl/hook.top/`。经 CDN 回源时协议头可能为空，必须用 `map` 优先透传 `$http_x_forwarded_proto`、空值回退 `$scheme`，否则应用的 HTTPS 门会把看板流判成 403。

看板 SSE 路径需要关闭缓冲并拉长读超时：

```nginx
location /api/dashboard/stream {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
}
```

改配置后 `nginx -t && systemctl reload nginx`。

## 7. 阿里云 CDN

加速域名 `hook.top`，业务类型为图片小文件/网页加速，源站填 ECS 公网 IP、**回源端口 443（HTTPS）**，回源 HOST 为 `hook.top`。域名 CNAME 为 `hook.top.w.kunlunea.com`，与 DNS 记录一致。

缓存规则只保留两条：

| 条件 | TTL | 权重 |
| --- | --- | --- |
| `/_next/static/` | 30 天 | 90 |
| `/api/` | 0 秒不缓存 | 99 |

默认 `/` 规则改为低权重并开启「优先遵循源站缓存策略」；`/blog`、`/about` 等动态页由源站 `private/no-store` 与短 TTL 规则配合。**「忽略 URL 参数」必须关闭**：看板设备 ID、搜索词、图标哈希都依赖查询串，忽略参数会造成数据串号。性能优化中开启 Gzip/Brotli，HTTP/2 在「HTTPS 配置」页单独开启；协议重定向选 HTTP→HTTPS。

SSE 心跳每 15 秒一帧，可穿透 CDN（回源超时设到 30 秒以上）；`/api/` 不缓存是硬性要求。

## 8. 发布后刷新 CDN

Next.js 生成的 HTML 带长 `s-maxage`，不刷新会一直看到旧页面。每次发布后在 CDN 控制台「刷新预热」做**目录刷新**：

```text
https://hook.top/
```

每日配额 100 次，任务通常秒级完成；用裸 URL（不带查询参数，参数不忽略会 MISS）验证新版独有文案。`/api/` 因 `no-store` 无需刷新。

## 9. 证书续期

免费证书约 90 天到期，需同时替换两处：**CDN 边缘证书**（HTTPS 配置页）和**源站 Nginx 证书**（`/etc/nginx/ssl/hook.top/`），替换后 `nginx -t && systemctl reload nginx`。到期前检查两处，避免边缘更新了源站没更新导致回源失败。

## 10. 已知缺口与排障

当前没有 SQLite 自动备份，也没有一键版本回滚（靠发布前 `cp -a` 旧目录与 Git 历史兜底），这是下一阶段的运维改进项。

| 现象 | 处理 |
| --- | --- |
| `deploy.sh` 构建期 OOM | 确认 4 GB swap 与 `--max-old-space-size=2048`，脚本已自动停服 |
| 服务起不来（127） | 检查 `/usr/local/bin/bun` 是否存在、systemd 副本是否已手工复制到 `/etc/systemd/system/` |
| 看板接口 503 | `QT_DASHBOARD_DB` 路径不存在或父目录权限不对；目录需 `700`、文件 `600` 且属主为 `qt-hook` |
| SSE 周期性断流 | Nginx 未关 `proxy_buffering`，或 CDN 回源超时过短 |
| 发布后仍是旧页面 | 做目录刷新；验证时用裸 URL 加新文案 grep |
| 回源 403 | `X-Forwarded-Proto` 透传 `map` 配置缺失或被 CDN 回源协议覆盖 |

完整的环境变量、rsync 排除项、CDN 规则与日志排障见站内[部署与运维](/docs/delivery/deployment)，环境变量与账号接口契约见 [API 参考](/docs/web/api)。
