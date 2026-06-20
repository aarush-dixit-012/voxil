#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")"
DIST="$ROOT/dist"

# Clean dist
rm -rf "$DIST"
mkdir -p "$DIST"

echo "Building Voxil extension..."

# Copy static assets
cp "$ROOT/manifest.json" "$DIST/"
cp -r "$ROOT/assets" "$DIST/" 2>/dev/null || true
cp -r "$ROOT/icons" "$DIST/" 2>/dev/null || true
mkdir -p "$DIST/popup" "$DIST/settings" "$DIST/content" "$DIST/background"

# Copy HTML/CSS
cp "$ROOT/popup/popup.html" "$DIST/popup/"
cp "$ROOT/popup/popup.css" "$DIST/popup/"
cp "$ROOT/settings/settings.html" "$DIST/settings/"
cp "$ROOT/content/content-style.css" "$DIST/content/" 2>/dev/null || true

# Build TypeScript entry points
ENTRIES=(
  "background/service-worker.ts"
  "content/content-script.ts"
  "popup/popup.ts"
  "settings/settings.ts"
)

for entry in "${ENTRIES[@]}"; do
  srcPath="$ROOT/$entry"
  outPath="$DIST/${entry%.ts}.js"
  outDir=$(dirname "$outPath")

  if [ ! -f "$srcPath" ]; then
    echo "  SKIP (not found): $entry"
    continue
  fi

  mkdir -p "$outDir"
  echo "  Building: $entry"
  bun build "$srcPath" --outdir "$outDir" --target browser --minify
done

echo ""
echo "Build complete. Output: $DIST/"
echo "Load $DIST/ in chrome://extensions (Developer mode)"
