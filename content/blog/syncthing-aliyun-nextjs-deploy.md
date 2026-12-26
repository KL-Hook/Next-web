---
title: 用 Syncthing 同步代码到阿里云，再用 Nginx 部署 Next.js
summary: 本地开发、Syncthing 实时同步、服务器 Bun 构建、systemd 常驻与 Nginx 反向代理的完整流程，包含看板 SSE 长连接的专门配置。
publishedAt: "2026-12-26"
category: 部署运维
tags: [Syncthing, Nginx, 阿里云, Bun, Next.js, systemd]
icon: Nginx_Icon
featured: false
---

把 Next.js 项目放到自己的云服务器上，最容易卡住的不是写代码，而是三件事：**代码怎么稳定到达服务器、进程怎么常驻、外网怎么访问**。本文记录一套实际跑通的方案：本地照常开发，Syncthing 把项目目录实时同步到 Ubuntu 服务器，服务器用 Bun 安装依赖并构建，systemd 托管进程，Nginx 负责反向代理和 HTTPS。

## 一、先理清各工具的分工

| 工具 | 负责什么 | 不负责什么 |
| --- | --- | --- |
| Syncthing | 两台机器之间双向、实时同步项目文件 | 不安装依赖、不构建、不重启服务 |
| Bun | 服务器端安装依赖、构建和运行 Next.js | 不同步文件 |
| systemd | 让网站开机自启、崩溃自动重启 | 不提供域名访问 |
| Nginx | 监听 80/443，把请求反代到本机 3000 端口 | 不管理代码，也不是 Syncthing 的一部分 |

特别说明：**Syncthing 和 Nginx 是两个独立软件**。Syncthing 本身不提供 Nginx 配置，也不会替你安装 Nginx。但 Nginx 的配置文件可以放在项目目录里，随 Syncthing 一起同步过去，再用软链接挂到 Nginx 的配置目录——后文会给出具体做法。

整体链路：

```text
本地开发机 ──Syncthing（22000 端口，加密）──> 阿里云 ECS
                                                ├─ bun install / bun run build
                                                ├─ systemd 运行 next start（127.0.0.1:3000）
                                                └─ Nginx（80/443）─> 3000
```

## 二、服务器初始化：安装 Bun

以阿里云 ECS 的 Ubuntu（本文为 26.04）为例，先更新软件源。安装 Bun 前必须先装 `unzip`，否则官方安装脚本会报错 `unzip is required to install bun`：

```bash
sudo apt update
sudo apt install -y unzip curl
curl -fsSL https://bun.com/install | bash
source ~/.bashrc
bun --version
```

Bun 安装在 `/root/.bun/bin/bun`。用 root 运行服务时，systemd 单元里要写绝对路径，避免服务环境找不到命令。

## 三、安装并启动 Syncthing

Ubuntu 官方源自带 Syncthing（版本可能比官网最新版旧，但协议兼容，不影响同步）：

```bash
sudo apt update && sudo apt install -y syncthing
sudo systemctl enable --now syncthing@root
systemctl status syncthing@root
```

`apt` 安装的服务默认只把管理界面绑定在 `127.0.0.1:8384`，这是安全的：**8384 端口不要在云安全组放行**，否则任何人都能尝试打开你的同步管理台。

查看服务器设备 ID（后续配对要用）：

```bash
syncthing --device-id
```

阿里云安全组（控制台：ECS → 实例 → 安全组 → 入方向）只需要：

| 端口 | 来源 | 用途 |
| --- | --- | --- |
| 22 | 你的公网 IP/32 | SSH |
| 22000 | 你的公网 IP/32（IP 不固定时临时用 `0.0.0.0/0`） | Syncthing 同步 |
| 80、443 | `0.0.0.0/0` | 网站访问 |
| 8384 | **不放行** | 管理界面只走 SSH 隧道 |

## 四、在本地安装 Syncthing

开发机是 Linux 时，从官方 GitHub Release 下载二进制即可，不需要 root：

```bash
mkdir -p ~/.local/bin
curl -fsSL -o /tmp/syncthing.tar.gz \
  https://github.com/syncthing/syncthing/releases/download/v2.2.0/syncthing-linux-amd64-v2.2.0.tar.gz
tar -xzf /tmp/syncthing.tar.gz -C /tmp
cp /tmp/syncthing-linux-amd64-v2.2.0/syncthing ~/.local/bin/
```

本地启动时把 GUI 放到 **8385**，因为 8384 要留给 SSH 隧道转发服务器界面：

```bash
setsid syncthing serve --no-browser --gui-address 127.0.0.1:8385 \
  >/tmp/syncthing.log 2>&1 < /dev/null &
syncthing --device-id
```

建议把它加入桌面环境的开机自启；本文先用后台进程验证流程。

## 五、用 SSH 隧道访问服务器管理界面

在本地终端执行（`-f` 表示登录成功后转入后台）：

```bash
ssh -fN -L 8384:127.0.0.1:8384 root@<服务器公网IP>
```

之后浏览器打开两个地址：

- http://localhost:8384 —— **服务器**的 Syncthing（经 SSH 隧道）
- http://localhost:8385 —— **本地**的 Syncthing

注意区分：看到主机名是 `iZ2...` 之类的阿里云主机名、版本是 Linux 时，那是服务器的页面。这条隧道只转发管理界面，不传输代码。

## 六、配对两台设备

在服务器界面（8384）「添加远程设备」，填入本地设备 ID；在本地界面（8385）反向添加服务器设备 ID。为避免依赖官方发现服务器，可手动填写地址：

```text
tcp://<服务器公网IP>:22000
```

两端设备列表都显示「已连接」、连接类型为 `tcp-client` / `Direct` 后再添加文件夹。如果一直显示中继（Relay）也能用，只是速度略慢；国内网络下直连通常更稳。

## 七、编写 `.stignore`：哪些文件绝不能同步

`.stignore` 放在要同步的文件夹根目录，**每台设备各自生效，Syncthing 不会同步这个文件本身**，所以本地和服务器都要放一份。

Next.js 项目至少要排除依赖、构建产物、密钥和数据库。下面是一份可直接使用的规则：

```text
// 依赖：服务器单独 bun install，避免跨平台原生依赖
(?i)/node_modules

// 构建产物
/.next
/out
/build
/.vercel
*.tsbuildinfo
next-env.d.ts

// 环境变量与密钥
/.env
/.env.*
/.envrc

// 数据库、日志
*.sqlite
*.sqlite-shm
*.sqlite-wal
*.db
*.log

// 测试覆盖率
/coverage

// 系统垃圾
(?i).DS_Store
Thumbs.db
*~

// 版本库：历史交给 Git，避免两端同时写 .git
/.git
```

这里有一个容易踩的语法坑：**大小写标记 `(?i)` 必须位于整条规则的最前面**。写成 `/(?i)node_modules` 会被当作普通字符串，规则静默失效，结果是 `node_modules` 里几万个文件被同步（本次部署实际就遇到了）。规则以 `/` 开头表示相对于文件夹根目录锚定；注释行以 `//` 开头。

服务器端可以在添加文件夹前直接用命令预置这份文件：

```bash
mkdir -p /opt/qt-hook/Next-web
# 然后用 scp 或在 Web UI 的「忽略模式」里粘贴同一份规则
```

## 八、添加同步文件夹

在**本地界面（8385）**添加文件夹：

- 文件夹标签：`Next-web`
- 文件夹 ID：`next-web`（两端必须完全一致，区分大小写）
- 文件夹路径：`/home/hook/code-hook/Next-web`
- 「共享」标签勾选服务器设备

服务器端（8384）会收到共享请求，接受时把路径设为：

```text
/opt/qt-hook/Next-web
```

两端都确认忽略规则已加载。Syncthing 开始扫描后，网页会显示文件数和速率；因为 `node_modules`、`.next`、`.env.local` 已被忽略，首次同步的只是源码、`content/` 内容和配置文件。

## 九、在服务器上安装依赖并构建

同步完成后，在服务器执行：

```bash
cd /opt/qt-hook/Next-web
export PATH="$HOME/.bun/bin:$PATH"
bun install --frozen-lockfile
bun run build
```

构建期间 Next.js 可能需要联网下载 Inter、Geist Mono 等字体，确保服务器能访问相应 CDN。

**小内存机器先加 swap。** 1.7GB 内存的 ECS 在 TypeScript 类型检查阶段可能被 OOM Killer 杀掉，日志里只留下 `Failed to type check.` 而没有具体类型错误——这通常不是代码问题。加 2GB 交换分区即可：

```bash
fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo "/swapfile none swap sw 0 0" >> /etc/fstab
```

`free -h` 能看到 Swap 为 2.0Gi 后再重新构建。

**环境变量需要在服务器单独创建**，因为 `.env.local` 被忽略、不会同步。看板功能至少需要：

```dotenv
QT_DASHBOARD_SECRET=用 openssl rand -hex 32 生成
QT_DASHBOARD_DB=/var/lib/qt-hook/dashboard.sqlite
```

数据库放在项目目录之外的持久路径，并提前建好可写目录：

```bash
sudo mkdir -p /var/lib/qt-hook
sudo chown root:root /var/lib/qt-hook
chmod 700 /var/lib/qt-hook
```

## 十、用 systemd 让网站常驻

新建 `/etc/systemd/system/qt-hook.service`（项目里对应 `deploy/systemd/qt-hook.service`，可随同步分发）：

```ini
[Unit]
Description=QT-Hook Next.js site
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/qt-hook/Next-web
EnvironmentFile=/opt/qt-hook/Next-web/.env.local
Environment=PATH=/root/.bun/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ExecStart=/root/.bun/bin/bun run start -- -H 127.0.0.1
Restart=always
RestartSec=3
Environment=NODE_ENV=production
Environment=PORT=3000

[Install]
WantedBy=multi-user.target
```

`-H 127.0.0.1` 让 Next 只绑定回环地址，外部只能经 Nginx 访问；否则它默认监听所有网卡，虽然安全组未放行 3000，也不建议把应用端口直接暴露到公网。注意不能直接把 `node_modules/.bin/next` 写进 `ExecStart`：systemd 的默认 PATH 里没有 `node`，而 `.bin/next` 的 shebang 依赖它，服务会以 `127` 退出。

启用并启动：

```bash
systemctl daemon-reload
systemctl enable --now qt-hook
systemctl status qt-hook
curl -I http://127.0.0.1:3000
```

`next start` 默认监听 3000 端口，只让 Nginx 对外暴露 80/443，安全组不要放行 3000。

## 十一、安装 Nginx 并反向代理

服务器还没有 Nginx 时，先安装：

```bash
sudo apt install -y nginx
nginx -v
```

### 普通站点配置

新建 `/etc/nginx/sites-available/qt-hook.conf`：

```nginx
server {
    listen 80;
    server_name example.com;   # 没有域名时改成 _; 先用 IP 访问

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

启用站点并检查配置：

```bash
ln -s /etc/nginx/sites-available/qt-hook.conf /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
```

### 看板 SSE 必须单独配置

项目的 `/api/dashboard/stream` 是 Server-Sent Events 长连接。Nginx 默认会缓冲响应，导致事件延迟甚至断流，需要为该路径关闭缓冲并拉长超时：

```nginx
location /api/dashboard/stream {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Connection "";

    proxy_buffering off;
    proxy_cache off;
    chunked_transfer_encoding on;
    proxy_read_timeout 3600s;
}
```

把这段放在普通 `location /` 之前，Nginx 会优先匹配更长的路径。改完执行 `nginx -t && systemctl reload nginx`。

### 关于同步 Nginx 配置

可以把 Nginx 配置直接放在项目里，例如 `deploy/nginx/qt-hook.conf`，它会随 Syncthing 同步到服务器，然后软链接到 sites-enabled：

```bash
ln -s /opt/qt-hook/Next-web/deploy/nginx/qt-hook.conf \
  /etc/nginx/sites-enabled/qt-hook.conf
```

这样配置文件纳入 Git/同步目录，但 **Nginx 仍需单独安装，且每次改配置后都要手动 `nginx -t && systemctl reload nginx`**，Syncthing 不会替你重载。不要直接同步整个 `/etc/nginx`，以免把服务器上其他站点的配置覆盖掉。

### HTTPS

有域名且解析已指向服务器时，用 certbot 一键签发证书：

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d example.com
```

证书会自动续期；确认安全组放行了 443。没有域名时，先用 `server_name _;` 通过 `http://<公网IP>` 访问。

### 接入阿里云 CDN

如果站点已经放在阿里云 CDN 后面，在控制台「域名管理 → 管理 → 源站信息 → 新增源站信息」中这样填：

| 字段 | 填写 |
| --- | --- |
| 源站信息类型 | IP |
| IP | ECS 公网 IP，例如 `123.57.64.74` |
| 优先级 | 主（备源站留空即可） |
| 权重 | `10`（单源站时无实际影响） |
| 端口 | `443` |

**端口填 443 而不是 80**：上面的 Nginx 配置对 80 端口的所有请求返回 `301` 跳转到 HTTPS。CDN 如果用 HTTP（80）回源，会先收到一个跳转，再决定是否跟随，链路变长且容易出现回源异常；端口填 `443` 后，CDN 默认就以 HTTPS 回源，与 Nginx 的证书和 `server_name` 直接匹配。

保存后还要在左侧「回源配置」里确认两项（[官方文档](https://help.aliyun.com/zh/cdn/user-guide/configure-the-origin-protocol-policy)）：

1. **回源协议**：开启开关并选择 **HTTPS**（端口已是 443 时默认就是 HTTPS，显式指定更稳妥）。
2. **回源 HOST 与回源 SNI**：都保持/填写为加速域名 `hook.top`。源站只有一个站点时一般没问题，但 HTTPS 回源会校验证书，HOST/SNI 不正确会导致 `502` 或回源失败。

**缓存规则要区分静态资源和 API。** 推荐配置向导里默认会给 `/` 目录缓存 1 个月、权重 99 并「忽略参数」，这两个默认值对 Next.js 站点都不合适。阿里云 CDN 的规则权重范围是 1–99，**数值越大越优先，同权重时先创建的规则优先**（[官方优先级说明](https://help.aliyun.com/zh/cdn/user-guide/configure-the-cdn-cache-expiration-time)）。因此要先把默认 `/` 规则的权重调低（如改为 1），再新增权重 99 的具体路径规则，否则 `/api/` 规则会被权重 99 且创建更早的 `/` 规则盖掉：

| 规则条件 | 过期时间 | 权重 | 优先遵循源站缓存策略 |
| --- | --- | --- | --- |
| 目录 `/_next/static/` | 30 天（或 1 年） | 99 | 开启，Next 对带哈希的产物返回 immutable |
| 目录 `/api/` | 不缓存（0） | 99 | 关闭，看板、搜索、图标均为动态响应 |
| 目录 `/blog-assets/`（可选） | 30 天 | 99 | 开启，文章配图 |
| `/`（默认兜底，需编辑原规则） | 1 天 | 改为 1 | **开启**，让 Next 的 `s-maxage` 与 `no-cache` 头生效 |

注意：在规则列表里**编辑**原来的 `/` 规则，不要新增第二条 `/`；同名规则同权重时旧的会先生效。默认 `/` 规则还要把**「优先遵循源站缓存策略」打开**，同时保持「忽略源站不缓存标头」关闭——这样静态页命中长缓存，`/dashboard` 等动态页的 `no-store/private` 不会被 CDN 错误缓存。

**「忽略参数」必须关闭，改为保留参数。** 本站大量功能依赖查询串：`/dashboard?id=<UUID>` 选择设备、`/api/dashboard/stream?id=` 订阅指定设备、`/api/monitor/icon?id=&icon=` 取图标、`/api/blog-search?q=` 搜索。若 CDN 去掉 `?` 后再算缓存 key，不同参数的请求会命中同一份响应，造成设备数据串号或搜索结果错乱。「保留回源参数」保持「是」。

**Range 回源**建议开启（选「开启 Range 回源（大文件场景推荐配置）」），对大文件和视频更友好。另外注意 CDN 边缘证书与源站证书是两份：CDN 的「HTTPS 配置」里要单独部署 hook.top 的证书（上传阿里云下载的 `.pem/.key` 或申请免费证书），它负责客户端到 CDN 的加密；ECS 上 `/etc/nginx/ssl/` 的证书负责 CDN 到源站的加密。

**「防止费用超额」建议跳过封顶，改用告警。** 推荐向导里的流量封顶、带宽封顶和 HTTPS 请求数封顶，阈值触发后会由系统**直接把域名下线**，个人博客被异常刷量时反而会被动断站；而且默认阈值（如每小时 1TB）在触发前已可能产生高额费用。建议三项都跳过，改在「费用中心 → 预算管理」设置月度预算告警，并在「云监控 → 报警规则」给 CDN 流量/带宽配通知，收到告警后再手动封禁异常 URL 或下线。若坚持使用硬封顶，注意统计周期尽量选「每天」、阈值按可接受的日流量设置。

**SSE 长连接要特别注意超时。** 阿里云 CDN 回源 HTTP 请求超时默认 30 秒，全链路最长只能设到 **150 秒**（[官方说明](https://help.aliyun.com/zh/cdn/user-guide/configure-a-timeout-period-for-back-to-origin-http-requests)）。本项目的 `/api/dashboard/stream` 是 SSE，服务端空闲时每 15 秒发一条注释心跳，让连接持续有数据；CDN 边缘通常会流式透传而不是等响应结束，但建议接入后在「缓存配置 → 回源超时」把超时调到允许的最大值，并实际打开 `/dashboard` 观察是否周期性断流。前端用 `fetch` 读取流，连接中断后会自动重连，短暂断开可自愈。

如果实测 CDN 会在 150 秒强制切断流，彻底的做法是让看板接口**绕过 CDN**：新增一个不接入 CDN 的子域名（如 `origin.hook.top`），A 记录直接指向 ECS 公网 IP，Nginx 为该域名提供同样的反代与 SSE 配置，并把前端的流地址从同源相对路径改为可配置的绝对地址（当前代码写死为 `/api/dashboard/stream`，需要增加一个环境变量前缀）。

最后一步是 **DNS 切换**：CDN 添加域名后会分配一个 CNAME 地址（形如 `*.kunlun*.com` 或 `*.cdn-dns.com`）。到域名解析服务商那里，把 `hook.top` 的记录从原来指向 ECS 的 A 记录改为指向该 CNAME（主机记录 `@`）。切换生效后，响应头里通常会出现 CDN 的标识（如 `Via`、`Tengine`、`Ali-Swift`），此时 `curl -I https://hook.top/` 看到的 `server` 不再是源站的 `nginx`，说明流量已进入 CDN。安全组的 443 已对全网放行，因为 CDN 回源节点的来源 IP 不固定，无法逐段加白名单。

域名在阿里云云解析时（NS 为 `*.alidns.com`），最省事的是在 CNAME 配置页点「打开 CNAME 配置向导」一键修改；手动操作则是在云解析里**把 `@` 的 A 记录直接改成 CNAME**（记录值为 CDN 分配的地址）。同一主机记录不能同时存在 A 和 CNAME，必须替换，否则解析冲突。若还需要 `www` 子域名，要在 CDN 单独添加 `www` 加速域名并配置它自己的 CNAME，或在云解析做 URL 转发到主域名。

> 可选加固：切换 CNAME 后，用户仍可直接用 ECS 公网 IP 访问源站（安全组 80/443 对全网开放），从而绕过 CDN 缓存与防护。若不希望被绕过，可在 Nginx 或安全组中限制 443 仅允许阿里云 CDN 回源 IP 段访问（回源 IP 段见阿里云 CDN 官方文档），个人站点通常可以暂不配置。

**CNAME 生效后的实测要点。** 用公共 DNS（如 `https://dns.alidns.com/resolve?name=hook.top&type=CNAME`）确认解析到 `*.kunlunea.com`，再用 `curl -I --resolve hook.top:443:<CDN边缘IP> https://hook.top/` 验证：响应头出现 `Server: Tengine` 与 `Via: ...kunlun...` 表示已进入 CDN；同一静态页第二次请求应返回 `X-Cache: HIT`；`/api/` 路径始终 `MISS` 且带 `no-store`；`/api/dashboard/stream` 能立即收到 `data:` 帧说明 SSE 未被缓冲。注意：**流量进入 CDN 后，源站 Nginx 的 80→443 跳转不再作用于浏览器**，CDN 边缘会直接以 HTTP 返回 200；需要在 CDN 的「HTTPS 配置」里单独开启 **HTTP→HTTPS 强制跳转**，否则 `http://hook.top` 不会跳转到 HTTPS。

## 十二、一条命令完成日常发布

代码同步后，依赖没变时其实不需要重新安装。在项目里放一个 `deploy.sh`（同样会被 Syncthing 同步）：

```bash
#!/usr/bin/env bash
set -euo pipefail
cd /opt/qt-hook/Next-web
export PATH="$HOME/.bun/bin:$PATH"

bun install --frozen-lockfile
bun run build
systemctl restart qt-hook
```

服务器执行 `bash deploy.sh` 即可完成构建与重启。也可以让 Syncthing 在同步完成后触发它，但初期手动执行更安全，能看到构建错误。

## 十三、常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 本地打不开 `localhost:8384` | SSH 隧道断了，重新执行 `ssh -fN -L 8384:127.0.0.1:8384 root@IP` |
| 8385 被占用或想区分两端界面 | 本地 GUI 改用其他端口；8384 固定留给隧道 |
| 设备一直连不上 | 安全组未放行 22000，或来源 IP 限制过严；检查 `tcp://IP:22000` |
| `node_modules` 被大量同步 | `.stignore` 规则写错，`(?i)` 必须在模式开头；两端都要更新 |
| 看板接口返回 503 | 多为 `QT_DASHBOARD_DB` 路径不存在或目录不可写，检查 `/var/lib/qt-hook` 权限 |
| SSE 频繁断开 | Nginx 未关闭 `proxy_buffering` 或 `proxy_read_timeout` 太短 |
| 重启后网站不可访问 | 确认 `systemctl enable qt-hook` 已执行；Syncthing 服务也已 enable |
| 服务器 `.env.local` 被覆盖 | 检查 `.stignore` 中 `/.env.*` 是否存在；密钥文件永远不要同步 |

## 十四、小结

这套方案的边界很清晰：**Syncthing 只负责把源码送到服务器，构建、进程、反代和证书分别由 Bun、systemd、Nginx 和 certbot 负责**。第一次配置花半小时，之后的日常流程就退化成「本地改代码 → 等同步完成 → 服务器跑一次 `deploy.sh`」。需要版本回滚时，Git 仍然是最可靠的历史来源，Syncthing 镜像工作目录但不替代提交记录。
