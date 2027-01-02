#!/usr/bin/env bash
# 服务器发布脚本：在 /opt/qt-hook/Next-web 下执行 bash deploy/deploy.sh
set -euo pipefail

cd /opt/qt-hook/Next-web
export PATH="$HOME/.bun/bin:$PATH"

# systemd 的 EnvironmentFile 不带 "-" 前缀，文件缺失会导致服务启动失败。
if [[ ! -f .env.local ]]; then
  echo "错误：缺少 .env.local，systemd 将无法启动 qt-hook 服务" >&2
  exit 1
fi
if ! grep -q '^QT_DASHBOARD_SECRET=' .env.local || ! grep -q '^QT_DASHBOARD_DB=' .env.local; then
  echo "警告：未完整配置 QT_DASHBOARD_SECRET/QT_DASHBOARD_DB，远程看板将关闭" >&2
fi

echo "== 安装依赖 =="
bun install --frozen-lockfile

# 1.7G 内存小机器：构建前先停服务，把内存让给 TypeScript/Turbopack，
# 否则类型检查峰值可能触发 OOM（即使有 swap 也可能瞬时被杀）。
echo "== 停止服务以释放构建内存 =="
systemctl stop qt-hook 2>/dev/null || true

echo "== 构建 =="
if ! NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=2048 bun run build; then
  echo "错误：构建失败，重新启动旧版本服务" >&2
  systemctl start qt-hook 2>/dev/null || true
  exit 1
fi

echo "== 配置低权限运行用户 =="
if ! id qt-hook >/dev/null 2>&1; then
  useradd --system --no-create-home --home-dir /opt/qt-hook \
    --shell /usr/sbin/nologin qt-hook
fi
# 服务以 qt-hook 用户运行，不能使用 /root/.bun；首次切换前需安装系统级 bun：
#   curl -fsSL https://bun.sh/install | BUN_INSTALL=/usr/local/bun bash
#   ln -sf /usr/local/bun/bin/bun /usr/local/bin/bun
if [[ ! -x /usr/local/bin/bun ]]; then
  echo "错误：/usr/local/bin/bun 不存在，qt-hook 用户将无法启动服务" >&2
  echo "请先执行：curl -fsSL https://bun.sh/install | BUN_INSTALL=/usr/local/bun bash && ln -sf /usr/local/bun/bin/bun /usr/local/bin/bun" >&2
  exit 1
fi
# 每次构建后产物属主是 root，统一交还给服务用户；目录需可写（.next 运行时缓存）。
chown -R qt-hook:qt-hook /opt/qt-hook/Next-web
chmod 600 .env.local
chown qt-hook:qt-hook .env.local
# 看板 SQLite 父目录需要该用户可写；从环境变量解析路径（兼容引号与 CR）。
dashboard_db=$(sed -n 's/^QT_DASHBOARD_DB=//p' .env.local | tr -d '"'"'"'\r' | tr -d '[:space:]')
if [[ -n "$dashboard_db" ]]; then
  db_dir=$(dirname "$dashboard_db")
  mkdir -p "$db_dir"
  chown -R qt-hook:qt-hook "$db_dir"
  chmod 700 "$db_dir"
  if [[ -e "$dashboard_db" ]]; then
    chmod 600 "$dashboard_db"
    chown qt-hook:qt-hook "$dashboard_db"
  fi
fi
echo "== 重载并重启服务 =="
systemctl daemon-reload
systemctl restart qt-hook

echo "== 健康检查 =="
for attempt in $(seq 1 15); do
  if systemctl is-active --quiet qt-hook && curl -fsS -o /dev/null http://127.0.0.1:3000/; then
    echo "服务已就绪（第 ${attempt} 次探测）"
    exit 0
  fi
  sleep 2
done
echo "错误：服务在 30 秒内未通过健康检查，请执行 systemctl status qt-hook 查看日志" >&2
exit 1
