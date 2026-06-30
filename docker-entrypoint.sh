#!/bin/sh
set -e

echo "========================================="
echo "  KIT - Ksquare Intelligent Testing"
echo "========================================="

echo "[1/2] Running database migrations..."
npm run db:push

echo "[2/2] Starting Node.js server..."
exec node dist/index.cjs
