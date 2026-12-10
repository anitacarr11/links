#!/bin/sh
# Gives every script and style link a new version number, kept the same across files.
cd "$(dirname "$0")" || exit 1
v=$(date +%Y%m%d%H%M%S)
for f in index.html app.js editor.js; do
  sed -E "s/\\.(js|css)\\?v=[0-9]+/.\\1?v=$v/g" "$f" > "$f.tmp" && mv "$f.tmp" "$f"
done
echo "version $v"
