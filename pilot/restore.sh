#!/bin/sh
# Always stage to a fresh directory. Never replace a live database.
set -eu
umask 077
src=${1:?snapshot ID or absolute backup directory}
dst=${2:?new absolute directory}
case "$dst" in /*) ;; *) exit 2;; esac
mkdir -m 700 "$dst"
case "$src" in
 /*) cp "$src/market.sqlite" "$src/issuer.pem" "$dst/";;
 *) restic --no-cache restore "$src" --target "$dst" --verify;;
esac
test -s "$dst/issuer.pem" && test -s "$dst/market.sqlite" || exit 1
export BB_DATA="$dst"
node pilot/store.mjs verify
node pilot/store.mjs fingerprint
