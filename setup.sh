#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
os=$(uname -s)
arch=$(uname -m)
case "$os" in Darwin|Linux) ;; *) echo "Use setup.ps1 on Windows"; exit 1;; esac
case "$arch" in arm64|aarch64) na=arm64;; x86_64) na=x64;; *) echo "Unsupported architecture"; exit 1;; esac
if ! command -v node >/dev/null || ! node -e 'process.exit(+process.versions.node.split(".")[0]>=24?0:1)' || ! command -v npm >/dev/null; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt -o "$tmp/SHASUMS256.txt"
  if [[ "$os" == Darwin ]]; then
    file=$(awk '/node-v[0-9.]+\.pkg$/ {print $2;exit}' "$tmp/SHASUMS256.txt")
  else
    file=$(awk -v a="$na" '$2 ~ ("^node-v24\\.[0-9]+\\.[0-9]+-linux-" a "\\.tar\\.xz$") {print $2;exit}' "$tmp/SHASUMS256.txt")
  fi
  [[ -n "$file" ]]
  curl -fsSL "https://nodejs.org/dist/latest-v24.x/$file" -o "$tmp/$file"
  if [[ "$os" == Darwin ]]; then
    (cd "$tmp"; grep "  $file$" SHASUMS256.txt | shasum -a 256 -c -)
    pkgutil --check-signature "$tmp/$file"
    echo "Node installation requires administrator permission"
    sudo installer -pkg "$tmp/$file" -target /
  else
    (cd "$tmp"; grep "  $file$" SHASUMS256.txt | sha256sum -c -)
    echo "Node installation into /usr/local requires administrator permission"
    sudo tar -xJf "$tmp/$file" --strip-components=1 -C /usr/local
  fi
  export PATH="/usr/local/bin:$PATH"
fi
node -e 'if(+process.versions.node.split(".")[0]<24)process.exit(1)'
npm ci
# Ubuntu/Debian x64: prefer packaged Chrome with system sandbox integration.
if [[ "$os" == Linux && "$na" == x64 ]] && command -v apt-get >/dev/null && ! command -v google-chrome-stable >/dev/null && ! command -v google-chrome >/dev/null; then
  if node --input-type=module -e 'import {options} from "./src/config/settings.mjs"; process.exit(options().chromeExecutable ? 1 : 0)'; then
    (
      chrome_tmp=$(mktemp -d)
      trap 'rm -rf "$chrome_tmp"' EXIT
      chmod 755 "$chrome_tmp"
      curl --proto '=https' -fsSL https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb -o "$chrome_tmp/google-chrome-stable.deb"
      echo "Installing Google Chrome Stable (administrator permission required)"
      sudo apt-get install -y "$chrome_tmp/google-chrome-stable.deb"
    )
  fi
fi
if ! node --input-type=module -e 'import {findBrowser} from "./src/platform/browser.mjs"; import {options} from "./src/config/settings.mjs"; process.exit(findBrowser(options())?0:1)'; then
  if [[ "$os" == Darwin ]]; then
    if command -v brew >/dev/null; then brew install --cask google-chrome; else npx --no-install playwright install chromium; fi
  elif command -v apt-get >/dev/null; then
    npx --no-install playwright install --with-deps chromium
  elif command -v dnf >/dev/null; then
    sudo dnf install chromium
  elif command -v pacman >/dev/null; then
    sudo pacman -S --needed chromium
  else
    echo "Unsupported Linux package manager; install Chromium and system libraries manually"; exit 1
  fi
fi
if [[ "$os" == Linux ]] && command -v apt-get >/dev/null; then
  npx --no-install playwright install-deps chromium
fi
npm run doctor
echo "Setup complete. Run npm run start -- https://www.tiktok.com/@USERNAME/live"
