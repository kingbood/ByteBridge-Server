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
 latest) restic --no-cache restore latest --tag bytebridge --target "$dst" --verify;;
 *[!a-f0-9]*) echo 'Expected hex snapshot ID' >&2; exit 2;;
 *) restic --no-cache restore "$src" --target "$dst" --verify;;
esac
for f in market.sqlite issuer.pem;do
 test -f "$dst/$f" && test -s "$dst/$f" && test ! -L "$dst/$f" || exit 1
 chmod 600 "$dst/$f"
done
export BB_DATA="$dst"
issuer=$(node pilot/store.mjs fingerprint)
if [ -n "${BB_EXPECTED_ISSUER:-}" ] && [ "$issuer" != "$BB_EXPECTED_ISSUER" ];then
 echo "Issuer fingerprint mismatch" >&2
 exit 1
fi
node pilot/store.mjs verify
printf '%s\n' "$issuer"
