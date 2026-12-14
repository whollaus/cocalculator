#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
WORKSPACE_DIR="$(cd "$APP_DIR/.." && pwd)"
ARCHIVE="${1:-$WORKSPACE_DIR/cocalculator.tar.gz}"

if [ ! -s "$ARCHIVE" ]; then
	echo "Release archive not found or empty: $ARCHIVE" >&2
	exit 66
fi

"${PHP_BIN:-php}" "$SCRIPT_DIR/verify-tar-compatibility.php" "$ARCHIVE"

LIST_FILE="$(mktemp "${TMPDIR:-/tmp}/cocalculator-archive-list.XXXXXX")"
EXTRACT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/cocalculator-archive.XXXXXX")"
REFERENCES_FILE="$(mktemp "${TMPDIR:-/tmp}/cocalculator-js-refs.XXXXXX")"
trap 'rm -f "$LIST_FILE" "$REFERENCES_FILE"; rm -rf "$EXTRACT_DIR"' EXIT

tar -tzf "$ARCHIVE" > "$LIST_FILE"
grep -qx 'cocalculator/appinfo/info.xml' "$LIST_FILE"
grep -qx 'cocalculator/css/cocalculator-main.css' "$LIST_FILE"
grep -q '^cocalculator/js/' "$LIST_FILE"

if grep -Ev '^cocalculator(/|$)' "$LIST_FILE" | grep -q .; then
	echo "Release archive contains files outside the cocalculator directory." >&2
	exit 65
fi

if grep -Eq '(^|/)(docs|scripts|tests|\.github|node_modules|\.git|README\.md|FEATURES\.md|SECURITY\.md)(/|$)' "$LIST_FILE"; then
	echo "Release archive contains repository-only files." >&2
	exit 65
fi

if grep -Eq '(^|/)(\._[^/]+|\.DS_Store)(/|$)' "$LIST_FILE"; then
	echo "Release archive contains macOS metadata." >&2
	exit 65
fi

tar -xzf "$ARCHIVE" -C "$EXTRACT_DIR"

if grep -R -Fq '/apps/cocalculator/js/' "$EXTRACT_DIR/cocalculator/js"; then
	echo "Release archive contains a hard-coded frontend asset path." >&2
	exit 65
fi

find "$EXTRACT_DIR/cocalculator/js" -type f -name '*.js' -exec grep -ohE 'cocalculator-[A-Za-z0-9_./-]+\.js' {} + | sort -u > "$REFERENCES_FILE" || true
while IFS= read -r referencedChunk; do
	if [ -n "$referencedChunk" ] && ! grep -qx "cocalculator/js/$referencedChunk" "$LIST_FILE"; then
		echo "Release archive is missing referenced chunk: $referencedChunk" >&2
		exit 65
	fi
done < "$REFERENCES_FILE"

echo "Release archive verified: $ARCHIVE"
