本页搭建的是 `Next-web` 网站。只阅读手册、写博客或开发页面时，不用安装 Rust、下载工具或数据库服务。要在网页上查看自己的电脑，再按文末步骤连接桌面应用。

## 准备工具

先获取项目源码，在含 `package.json`、`bun.lock` 和 `app/` 的 `Next-web` 目录打开终端。安装 [Node.js](https://nodejs.org/) 与 [Bun](https://bun.sh/)。本项目使用 Bun 管理依赖和执行脚本；本次本地开发环境为 Node.js 26.14.0、Bun 1.4.5，这是复现参考，不是最低版本声明。

也可以直接执行 `bun install --frozen-lockfile` 和 `bun run dev`，下面的终端演示对应安装依赖与启动开发服务的过程：

```terminal-replay web-dev

```

安装命令按锁文件还原依赖，若提示锁文件与清单不一致，先核对两者是否来自同一次提交。不要为了消除提示直接删除锁文件。终端出现本地地址后保持进程运行，另开终端检查服务。默认示例为 `http://localhost:3000`，如有冲突请替换为终端显示的端口。

```bash
curl -fsS http://localhost:3000/api/blog-search
```

看到 JSON 数组说明博客搜索接口已响应。再打开 [文档](/docs)，点击侧栏章节，按 `Ctrl+K` 或 `⌘K` 搜索一篇博客。网页能阅读但看板没有设备，在未接入桌面端时是正常结果。

## 按需配置服务端

在项目根目录的 `.env.local` 保存本地配置。修改后重启开发服务。普通内容站可以跳过本节。不要给以下变量添加 `NEXT_PUBLIC_` 前缀，也不要提交密钥、数据库或真实配置截图。

| 变量                            | 作用                             | 不配置时                   |
| ------------------------------- | -------------------------------- | -------------------------- |
| `GITHUB_USERNAME`               | 关于页贡献数据的用户名           | 默认 `KL-Hook`             |
| `GITHUB_TOKEN`、`GITHUB_TOKENS` | 服务端获取 GitHub 数据的凭据来源 | 可用数据受限，检查快照提示 |
| `QT_DASHBOARD_SECRET`           | 私有看板服务端哈希密钥           | 不提供完整的私有看板服务   |
| `QT_DASHBOARD_REVOKE_KEY`       | 独立的网页移除密钥               | 禁用网页移除远程设备       |
| `QT_DASHBOARD_DB`               | SQLite 数据库文件的绝对路径      | 不能持久化远程设备         |

以下为 Linux 示例，先准备站点进程有写权限的私有目录。第二行是注释，必须换成自己生成的值并去掉行首 `#` 才生效。

```dotenv
QT_DASHBOARD_DB=/var/lib/qt-hook/dashboard.sqlite
# QT_DASHBOARD_SECRET=在本机生成后填入
# QT_DASHBOARD_REVOKE_KEY=需要网页移除时另行生成
```

可在本机运行 `openssl rand -hex 32` 生成随机值，妥善保存。服务端要求去掉首尾空白后至少 24 个字符、至少 10 种不同字符，原值最长 512 个字符。`QT_DASHBOARD_SECRET` 只用于服务端哈希。`QT_DASHBOARD_REVOKE_KEY` 须满足相同要求，且去掉首尾空白后与前者不同。未配置或无效时仅禁用网页移除；查看和生成配对码仍免登录，桌面端可自行解绑。远程连接使用 HTTPS，数据库放在持久卷中，不能放入 `public/`。

## 联调路径

- **同机开发**：用同一 Unix 用户运行桌面应用和网站开发服务。桌面端开启监控与本地直连，用本机浏览器打开 `/dashboard`。不需要配置远程变量。
- **远程共享**：配置上表两个看板变量，确认服务端支持 SQLite、持久写入和持续发送事件。打开看板生成配对码，在桌面端填写站点根地址并配对。具体操作见 [Web 仪表盘](/docs/monitor/dashboard)。

## 提交前检查

在网站根目录执行以下命令。第二条需要前面启动的本地开发服务和 Bash，它会临时创建、修改并删除测试文章，不要指向线上站点。

```bash
bun run check
bun run test:content http://localhost:3000
```

`check` 包含 ESLint、类型生成与检查、Bun 测试、Prettier 检查，不包括内容冒烟测试或生产构建。发布前停止同目录的开发服务，执行：

```bash
bun run build
bun run start
```

`start` 使用已生成的生产构建，不会启用本地直连。部署时要保留服务端运行环境、博客内容与所需静态文件。只上传静态页面无法提供动态搜索和私有看板。新增手册路由后重新构建；部署到只读镜像时，修改博客也需更新镜像。

遇到页面 404、搜索内容滞后或看板无数据，按[常见问题排查](/docs/web/troubleshooting)逐层检查。
