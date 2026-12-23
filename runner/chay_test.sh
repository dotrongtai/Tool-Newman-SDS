#!/usr/bin/env bash
# macOS / Linux: chạy giao diện test. Lần đầu: chmod +x chay_test.sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then echo "[LỖI] Chưa cài Node.js. Tải bản LTS tại https://nodejs.org"; exit 1; fi
major=$(node -p "process.versions.node.split('.')[0]")
if [ "$major" -lt 16 ]; then echo "[LỖI] Cần Node.js 16 trở lên (đang dùng $(node -v))"; exit 1; fi
if [ ! -d node_modules/newman ] || [ ! -d node_modules/playwright-core ]; then
  echo "Đang cài thư viện lần đầu, vui lòng chờ..."
  if [ -f package-lock.json ]; then npm ci --no-fund --no-audit; else npm install --no-fund --no-audit; fi || { echo "[LỖI] Cài thư viện thất bại. Kiểm tra mạng / proxy công ty (npm config set proxy ...)"; exit 1; }
fi
node server.js "$@"
