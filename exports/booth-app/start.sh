#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
echo "启动同人展摊位申请页服务: http://127.0.0.1:8080"
node server.js
