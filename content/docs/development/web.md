本页搭建的是 `Next-web` 网站。只阅读手册、写博客或开发页面时，不需要 Rust、下载工具或数据库服务；要在网页查看本机电脑，再按文末联调。项目使用 Bun 管理依赖与脚本（本机复现参考 Node.js 26.14.0、Bun 1.4.5，非最低版本声明）。

## 启动

在含 `package.json`、`bun.lock`、`app/` 的 `Next-web` 根目录：

```bash
bun install --frozen-lockfile
bun run dev
```

锁文件与清单不一致时先核对两者是否来自同一次提交，不要删除锁文件。默认地址 `http://localhost:3000`，端口冲突以终端输出为准。验证搜索接口：

```bash
curl -fsS http://localhost:3000/api/blog-search
```

返回 JSON 数组即正常；打开 [文档](/docs) 按 `Ctrl/⌘+K` 可搜索。未接入桌面端时看板无设备是正常的。

## 服务端环境变量

在根目录 `.env.local` 配置，修改后重启。普通内容站可全部跳过；不要加 `NEXT_PUBLIC_` 前缀，也不要提交密钥、数据库或配置截图。

| 变量 | 作用 | 不配置时 |
| --- | --- | --- |
| `GITHUB_TOKEN`、`GITHUB_TOKENS` | GitHub 贡献数据凭据（多个用空白/逗号/分号分隔） | 在线数据受限，回退本地快照 |
| `QT_DASHBOARD_SECRET` | 看板与账号令牌的服务端哈希密钥 | 私有看板与账号服务不可用 |
| `QT_DASHBOARD_DB` | SQLite 数据库文件绝对路径 | 不能持久化远程设备与账号 |
| `RESEND_API_KEY` | 验证码与密码重置邮件（`re_` 开头） | 发信接口 503，其他功能不受影响 |
| `RESEND_FROM` | 可选发件人，默认 `QT-Hook <noreply@hook.top>` | 使用默认地址 |
| `SITE_URL` | 可选；重置邮件链接的站点根地址 | 按 `X-Forwarded-Proto`/`Host` 推导，兜底 `https://hook.top` |

`QT_DASHBOARD_SECRET` 去掉首尾空白后至少 24 字符、至少 10 种不同字符、最长 512，可用 `openssl rand -hex 32` 生成。数据库路径放在进程有写权限的持久目录，不能放进 `public/`。

## 联调路径

- **同机开发**：同一系统用户运行桌面端与网站开发服务，桌面端开启监控与「本地直连」，浏览器打开 `/dashboard`，无需远程变量。
- **远程共享**：配置看板两个变量，确认 SQLite 可写、SSE 可持续推送；看板生成配对码后在桌面端填写站点根地址配对，见 [Web 仪表盘](/docs/monitor/dashboard)。

## 提交前检查

```bash
bun run check
bun run test:content http://localhost:3000
```

`check` 含 ESLint、类型生成与检查、Bun 测试、Prettier，不含内容冒烟与生产构建。`test:content` 需本地 dev 服务，会临时创建、修改并删除测试文章，**不要指向线上站点**。发布前停掉 dev 服务后执行 `bun run build`、`bun run start`（`start` 使用生产构建，不启用本地直连）。

新增手册路由需在 `lib/site/navigation.ts` 登记并重新构建；部署到只读镜像时博客也需随版本发布。页面 404、搜索滞后或看板无数据时按[常见问题](/docs/web/troubleshooting)排查；生产部署见[部署与运维](/docs/delivery/deployment)。
