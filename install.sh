#!/usr/bin/env bash
# ==============================================================================
# GAIA / NEXUS · One-Click Install & Setup Script
# Tailored for macOS Big Sur (11.7.1) and Modern Unix Environments
# ==============================================================================

set -e

echo "=============================================================================="
echo "GAIA / NEXUS · Setting up Structured System & Web Worker PoW Engine"
echo "Target OS: macOS Big Sur 11.7.1 / Node.js Runtime"
echo "=============================================================================="

# 1. Check Node.js & npm / bun
if ! command -v node &> /dev/null; then
    echo "[ERROR] Node.js is required but not installed."
    echo "Please install Node.js (v18+ recommended) from https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node -v)
echo "[INFO] Found Node.js version: $NODE_VERSION"

# 2. Install Dependencies
echo "[INFO] Installing dependencies via npm..."
npm install

# 3. Create workspace directory for local persistence
mkdir -p workspace
mkdir -p dist

echo "=============================================================================="
echo "Installation & Build Setup Complete!"
echo "=============================================================================="
echo "To start the application in development mode (with Hot Reload / Vite proxy):"
echo "    npm run dev"
echo ""
echo "To build for production & start the full-stack server:"
echo "    npm run build"
echo "    npm start"
echo ""
echo "Access the app in your browser at: http://localhost:3000"
echo "=============================================================================="
