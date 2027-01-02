---
title: 部署与运维：CDN、源站、systemd 与发布流程
---

本文是 Next-web 生产环境的唯一运维清单。桌面端发布见 [CI](/docs/delivery/ci)，应用内数据与本地文件见[本地数据模型](/docs/internals/data-model)，Web 接口契约见 [API 接口参考](/docs/web/api)。

## 1. 生产拓扑

```text
浏览器
  │ HTTPS
  ▼
阿里云 CDN（hook.top，控制台配置，不在代码仓库）
  │ HTTPS 回源（HOST=hook.top）
  ▼
ECS 123.57.64.74 · Nginx 1.28（443，证书 /etc/nginx/ssl/hook.top/）
  │ proxy_pass http://127.0.0.1:3000
  ▼
systemd qt-hook · /usr/local/bin/bun run start（用户 qt-hook）
  │ 读写
  ▼
/opt/qt-hook/data/dashboard.sqlite（700/600）
```

出站依赖：Resend（邮件）、GitHub API（贡献图）、GitHub Releases（桌面端更新，与本站无关）。CDN、Nginx、应用三层中，**只有 Nginx 与应用在仓库 `deploy/` 内有文件**；CDN 规则全部在阿里云控制台维护。

## 2. 服务器基线

| 项 | 现状（2027-01） |
| --- | --- |
| 实例 | 阿里云 ECS，Ubuntu 26.04，2 核 / 1.7 GiB 内存 / 40 GB 盘 |
| SSH | `ssh qt-hook`（root@123.57.64.74，ed25519 密钥），已关闭密码认证 |
| 代码目录 | `/opt/qt-hook/Next-web`（rsync 同步，非 git clone） |
| 数据目录 | `/opt/qt-hook/data`（仅 qt-hook 可写，700/600） |
| 运行时 | `/usr/local/bin/bun`（1.5.0，系统路径；qt-hook 用户不可访问 /root/.bun） |
| 交换分区 | `/swapfile` 4 GiB（`/etc/fstab` 持久化），构建防 OOM |
| 证书 | DigiCert 免费证书，hook.top + www，`notAfter=2027-03-25 23:59:59 GMT`（约 90 天，手动续期） |

Nginx 启用方式是软链（不是复制）：

```text
/etc/nginx/sites-enabled/qt-hook.conf -> /opt/qt-hook/Next-web/deploy/nginx/qt-hook.conf
```

因此 rsync 更新仓库内的 Nginx 配置后，只需 `nginx -t && systemctl reload nginx`。HTTP vhost 另有一份 `sites-available/qt-hook-http.conf` 仅作回滚。

## 3. 环境变量（`.env.local`，600，属主 qt-hook）

文件位于 `/opt/qt-hook/Next-web/.env.local`，**不进 rsync、不进 git**（同步命令显式排除）。当前键名（值不在文档中记录）：

| 键 | 必需 | 说明 |
| --- | --- | --- |
| `QT_DASHBOARD_SECRET` | 是 | 看板与账号令牌的 HMAC 密钥；trim 后 24–512 字符、至少 10 种不同字符 |
| `QT_DASHBOARD_DB` | 是 | SQLite 绝对路径，必须在 qt-hook 可写目录（当前 `/opt/qt-hook/data/dashboard.sqlite`）；缺任一变量看板接口 503/404 |
| `RESEND_API_KEY` | 是（邮件功能） | `re_` 开头；建议用 Sending access 受限 key，而非 Full access |
| `GITHUB_TOKENS` | 否 | 贡献图 API 多 token（逗号分隔），缺失时用快照兜底 |
| `REACTBITS_LICENSE_KEY` | 否 | ReactBits 组件许可 |
| `RESEND_FROM` | 否 | 默认 `QT-Hook <noreply@hook.top>`（域名已在 Resend 验证） |

新增/修改变量后必须 `systemctl restart qt-hook`（EnvironmentFile 只在启动时读取）。编辑保持 600 与属主：

```bash
chown qt-hook:qt-hook /opt/qt-hook/Next-web/.env.local && chmod 600 /opt/qt-hook/Next-web/.env.local
```

## 4. 发布流程

### 4.1 同步代码（本机执行）

```bash
cd /home/hook/code-hook/Next-web
rsync -az --delete \
  --exclude='node_modules/' --exclude='.next/' --exclude='.git/' \
  --exclude='.env.local' --exclude='*.sqlite' --exclude='*.sqlite-shm' \
  --exclude='*.sqlite-wal' --exclude='.stfolder' --exclude='.stversions' \
  --exclude='.DS_Store' \
  ./ qt-hook:/opt/qt-hook/Next-web/
```

`--delete` 会删除服务器上本地没有的文件，但排除项（含 `.env.local`、数据库）不受影响。**发布前确认本地与服务器代码一致**（服务器可能有其他会话的改动，曾出现并行部署）。

### 4.2 服务器构建与重启

```bash
ssh qt-hook 'cd /opt/qt-hook/Next-web && bash deploy/deploy.sh'
```

脚本依次：`bun install --frozen-lockfile` → `systemctl stop qt-hook`（把内存让给构建）→ `NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=2048 bun run build` → 失败则自动 `systemctl start qt-hook` 拉起旧版本并退出非零 → `chown -R qt-hook:qt-hook`、修复 `.env.local`(600) 与数据目录(700/600) 权限 → `systemctl daemon-reload && systemctl restart qt-hook` → 最多 15 次、每次 2 秒的本机健康检查（`http://127.0.0.1:3000/`）。

### 4.3 systemd 单元必须手工同步

`deploy/systemd/qt-hook.service` 是仓库源文件，但 systemd 读取的是 **`/etc/systemd/system/qt-hook.service` 副本**，deploy.sh **不会**复制它。修改单元（如新增 `TimeoutStopSec=10`、`KillMode=mixed`）后必须：

```bash
scp deploy/systemd/qt-hook.service qt-hook:/etc/systemd/system/qt-hook.service
ssh qt-hook 'systemctl daemon-reload && systemctl restart qt-hook'
```

当前单元关键项：`User=qt-hook`、`EnvironmentFile=/opt/qt-hook/Next-web/.env.local`、`ExecStart=/usr/local/bin/bun run start -- -H 127.0.0.1`、`Restart=always`、`TimeoutStopSec=10`、`KillMode=mixed`。短停止超时用于避免 SSE 长连接拖住重启（默认 90 秒会导致 `failed (timeout)`）。

## 5. CDN 配置（控制台，无代码）

加速域名 `hook.top`（CNAME `hook.top.w.kunlunea.com`），源站 `123.57.64.74:443` HTTPS 回源、回源 HOST `hook.top`，仅中国内地。关键现状：

| 项 | 值 / 位置 |
| --- | --- |
| HTTP→HTTPS | 强制跳转已开启 |
| 忽略 URL 参数 | **关闭**（保留全部参数，避免 RSC/查询数据异常） |
| Gzip / Brotli | 性能优化页，均开启（实测 `Content-Encoding: br/gzip`） |
| HTTP/2 | **HTTPS 配置页**（不是性能优化页），已开启，ALPN 协商 h2；QUIC/HTTP3 默认关 |
| `/api/` 目录 | 0 秒不缓存，权重 99（覆盖所有 `/api/auth/*`、看板接口） |
| `/_next/static/` 目录 | 30 天，权重 90 |
| `/blog`、`/about`（无斜杠） | 60 秒，权重 2，**开启「忽略源站不缓存标头」** |
| `/blog/`、`/about/`（带斜杠） | 60 秒，权重 1；实际命中 Next.js 的 308 跳转 |

`/blog`、`/about` 源站为动态渲染（`force-dynamic` / `connection()`），默认发 `private, no-store`；若不开「忽略源站不缓存标头」，CDN 完全不缓存（`X-Swift-CacheTime: 0`）。规则保存后状态先显示「配置中」，约几十秒传播。

### 每次发布后刷新 CDN

静态 HTML 源站响应 `s-maxage=31536000`（1 年），**不刷新会长期看到旧页面**（旧 HTML 引用旧 hash chunk，自成一体）。在控制台「刷新预热」做**目录刷新** `https://hook.top/`（每日配额 100，约秒级完成）；`/api/` 本身 no-store 无需刷新。也可直接访问 `/domain/detail/hook.top/refresh`。

## 6. 日志与日常排障

```bash
ssh qt-hook
systemctl status qt-hook                 # 服务状态
journalctl -u qt-hook -f                # 应用日志（含 [auth] Resend 失败状态码）
journalctl -u qt-hook --since "10 min ago"
tail -f /var/log/nginx/access.log /var/log/nginx/error.log
```

| 现象 | 排查方向 |
| --- | --- |
| 看板/认证接口 503 或 404 | `QT_DASHBOARD_SECRET/DB` 缺失、DB 路径非绝对、数据目录权限不是 qt-hook 可写；`systemctl status` 看启动错误 |
| HTTPS 门返回 403 | Nginx 未正确透传 `X-Forwarded-Proto`；仓库配置用 map 优先取 CDN 头、空值回退 `$scheme`，不要写死 |
| SSE 心跳中断/缓冲 | `/api/dashboard/stream` 必须 `proxy_buffering off` + 3600s 超时；CDN 回源超时足够（15s 心跳可穿透） |
| CDN 仍显示旧页面 | 做目录刷新；确认浏览器不是本地缓存 |
| `/blog` 不命中缓存 | 检查「忽略源站不缓存标头」开关与权重；带斜杠规则只缓存 308 |
| 重启卡住/ failed timeout | 单元缺少 `TimeoutStopSec=10` 或未手工同步 `/etc/systemd/system` |
| 构建 exit 137 / TypeScript 阶段 OOM | 内存被占用；deploy.sh 已先停服务，确认 4G swap 存在且未被其他进程耗尽 |
| 邮件发送 502 | Resend key 无效/域名未验证；日志只有 HTTP 状态码，不含验证码 |

## 7. 备份与回滚

- **数据库目前无自动备份**（root crontab 与 `/etc/cron.d` 均无任务）。变更前手动备份，优先使用 SQLite 在线备份 API，避免直接 `cp` 到 WAL 中间态：

```bash
ssh qt-hook 'sudo -u qt-hook sqlite3 /opt/qt-hook/data/dashboard.sqlite ".backup /opt/qt-hook/data/dashboard.sqlite.bak-$(date +%F)"'
```

（服务器未装 sqlite3 CLI 时，可用 `bun -e` 调 `bun:sqlite` 的 `.backup()`，或在低峰停服后复制。）

- 代码侧当前是 rsync 覆盖、无版本保留；**deploy.sh 的「失败自动 start 旧版本」只在构建未破坏 `.next` 时有效，不等于完整回滚**。重大发布前建议先在服务器保留旧目录副本（`cp -a /opt/qt-hook/Next-web /opt/qt-hook/Next-web.bak`），回滚即 rsync 旧副本 + 重启 + CDN 刷新。
- `.env.local`、`dashboard.sqlite` 不在同步范围，不会被发布覆盖，但也因此不进任何版本管理，密钥丢失只能重新申请。

## 8. 证书续期（约每 90 天）

证书到期 **2027-03-25**，需同时更换两处：

1. **CDN 边缘**：数字证书管理服务中替换 hook.top 证书并在 CDN HTTPS 配置选择新证书；
2. **源站 Nginx**：替换 `/etc/nginx/ssl/hook.top/hook.top.pem` 与 `.key`（不要放入项目同步目录），然后 `nginx -t && systemctl reload nginx`；
3. 续期后做一次目录刷新，并确认 `curl -I https://hook.top/` 的证书链与 HSTS。

HSTS 当前为短有效期 `max-age=300`（首次启用试运行）；稳定后再考虑调大到 31536000，暂不加 `includeSubDomains`/`preload`。安全响应头推荐统一在 CDN 边缘维护，避免与 Nginx 重复下发。

## 9. 安全基线

- SSH 仅 publickey；`PasswordAuthentication no`（注意 `Include` 在主配置前部，新建 `60-*.conf` 无法覆盖 `50-cloud-init.conf`），并在 `/etc/cloud/cloud.cfg.d/99-disable-ssh-password.cfg` 防 cloud-init 还原。
- 应用以非特权用户 `qt-hook` 运行；systemd 单元与 Nginx 均不持有数据库外的敏感文件。
- 密钥只存在服务器 600 文件或 Resend/阿里云控制台；不在文档、日志、对话中回显完整值。
- 看板与账号当前对所有访客开放（登录体系已就位但本期不保护 `/dashboard`），这是有意的范围决策；后续接入访问控制时在 Nginx/应用层统一实施。

## 10. 相关文件与文档

| 职责 | 仓库位置 / 控制台 |
| --- | --- |
| 发布脚本（停服/构建/权限/健康检查） | `deploy/deploy.sh` |
| Nginx 站点配置（软链启用） | `deploy/nginx/qt-hook.conf` |
| systemd 单元源文件（需手工复制到 /etc） | `deploy/systemd/qt-hook.service` |
| CDN 规则、HTTP/2、压缩、刷新 | 阿里云控制台 `cdn/domain/detail/hook.top/*` |
| 环境变量定义 | 服务器 `.env.local`（无 `.env.example`，键名以本文为准） |
| 接口与限流 | [API 接口参考](/docs/web/api) |
| 桌面端 CI/发版 | [CI](/docs/delivery/ci) |
