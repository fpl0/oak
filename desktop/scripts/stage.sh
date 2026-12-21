#!/usr/bin/env bash
# Stages what the desktop app runs: the server and packages as source (Bun runs TypeScript and imports the
# course content at runtime), the built app, the sound pack, production node_modules, and the Bun binary.
# Run from anywhere; needs a finished `bun run build` and a mirrored sound pack in the repository.
set -euo pipefail
DESKTOP="$(cd "$(dirname "$0")/.." && pwd)"
# OAK_SRC: a checkout to stage from instead of this one (for example a clean worktree of a release commit).
ROOT="$(cd "${OAK_SRC:-$DESKTOP/..}" && pwd)"
STAGE="$DESKTOP/stage"
OAK="$STAGE/oak"

[ -f "$ROOT/dist/index.html" ] || { echo "dist/ is missing: run 'bun run build' first" >&2; exit 1; }
[ -f "$ROOT/sounds/pack.lock.json" ] || { echo "sound pack missing: run 'bun run sounds:mirror' first" >&2; exit 1; }

rm -rf "$STAGE"
mkdir -p "$OAK/app" "$OAK/sounds" "$STAGE/bin"

cp "$ROOT/package.json" "$ROOT/bun.lock" "$OAK/"
cp "$ROOT"/tsconfig*.json "$OAK/" 2>/dev/null || true
cp "$ROOT/app/package.json" "$OAK/app/"
# Staging can run from a working checkout. Never copy a local database, test learner or tutor cassette.
EXCLUDES=(--exclude node_modules --exclude .DS_Store --exclude '.env*' --exclude .oak --exclude '*.db'
  --exclude '*.db-*' --exclude '*.sqlite*' --exclude '*.test.ts' --exclude '*.test-data.*'
  --exclude '*.test-util.ts' --exclude '*.test-helper.*' --exclude '*.pw.ts' --exclude e2e
  --exclude testing --exclude __support__ --exclude __snapshots__ --exclude __tests__ --exclude '*.snap' --exclude testkit
  --exclude cassettes --exclude /server/src/tutor/backends/cli/live-smoke.ts
  --exclude /server/src/content/fixture.ts --exclude /content/validate --exclude /packages/notation/corpus
  --exclude /packages/grader/src/testing.ts)
rsync -a "${EXCLUDES[@]}" "$ROOT/server" "$ROOT/packages" "$ROOT/patches" "$ROOT/content" "$ROOT/dist" "$OAK/"
if [ -d "$ROOT/vendor" ]; then
  rsync -a "${EXCLUDES[@]}" "$ROOT/vendor" "$OAK/"
fi
# Only the pack version the lock names: the server serves no other, and older versions (and the mirror's source
# cache, sounds/pack/.sources) would only make the download bigger.
V="$(bun -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).packVersion)' "$ROOT/sounds/pack.lock.json")"
[[ "$V" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ ]] || { echo "Invalid sound pack version" >&2; exit 1; }
[ -d "$ROOT/sounds/pack/$V" ] || { echo "sounds/pack/$V is missing: run 'bun run sounds:mirror' first" >&2; exit 1; }
mkdir -p "$OAK/sounds/pack"
rsync -a --exclude .DS_Store "$ROOT/sounds/pack/$V" "$OAK/sounds/pack/"
cp "$ROOT/sounds/pack.lock.json" "$OAK/sounds/"

(cd "$OAK" && bun install --production --frozen-lockfile --ignore-scripts)

cp "$(readlink -f "$(command -v bun)")" "$STAGE/bin/bun"
chmod 755 "$STAGE/bin/bun"
"$STAGE/bin/bun" --version >/dev/null || { echo "Copied Bun binary failed --version (version-manager shim?)" >&2; exit 1; }
node "$DESKTOP/scripts/verify-runtime.cjs" "$OAK"
echo "staged $(du -sh "$STAGE" | cut -f1) in $STAGE"
