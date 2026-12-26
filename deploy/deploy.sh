#!/usr/bin/env bash
# 服务器发布脚本：在 /opt/qt-hook/Next-web 下执行 bash deploy/deploy.sh
set -euo pipefail

cd /opt/qt-hook/Next-web
export PATH="$HOME/.bun/bin:$PATH"

echo "== 安装依赖 =="
bun install --frozen-lockfile

echo "== 构建 =="
bun run build

echo "== 重启服务 =="
systemctl restart qt-hook

echo "== 健康检查 =="
sleep 2
curl -sS -I http://127.0.0.1:3000 | head -1
