#!/bin/sh
# Always stage to a fresh directory. Never replace a live database.
set -eu
umask 077
src=${1:?snapshot ID or absolute backup directory}
dst=${2:?new absolute directory}
case "$dst" in /*) ;; *) exit 2;; esac
mkdir -m 700 "$dst"
case "$src" in
 /*)
  cp "$src/market.sqlite" "$src/issuer.pem" "$dst/"
  if [ -e "$src/subscription-key.pem" ] || [ -L "$src/subscription-key.pem" ];then
   test -f "$src/subscription-key.pem" && test ! -L "$src/subscription-key.pem" || exit 1
   cp "$src/subscription-key.pem" "$dst/"
  fi;;
 latest) restic --no-cache restore latest --tag bytebridge --target "$dst" --verify;;
 *[!a-f0-9]*) echo 'Expected hex snapshot ID' >&2; exit 2;;
 *) restic --no-cache restore "$src" --target "$dst" --verify;;
esac
for f in market.sqlite issuer.pem;do
 test -f "$dst/$f" && test -s "$dst/$f" && test ! -L "$dst/$f" || exit 1
 chmod 600 "$dst/$f"
done
export BB_DATA="$dst"
subscription=$(node pilot/backup-key.mjs)
if [ -n "${BB_EXPECTED_SUBSCRIPTION:-}" ] && [ "$subscription" != "$BB_EXPECTED_SUBSCRIPTION" ];then
 echo "Subscription key fingerprint mismatch" >&2
 exit 1
fi
if [ "$subscription" = legacy ];then
 echo "Legacy database. Initializing a new subscription key on the staged copy." >&2
else
 chmod 600 "$dst/subscription-key.pem"
fi
issuer=$(node pilot/store.mjs fingerprint)
if [ -n "${BB_EXPECTED_ISSUER:-}" ] && [ "$issuer" != "$BB_EXPECTED_ISSUER" ];then
 echo "Issuer fingerprint mismatch" >&2
 exit 1
fi
node pilot/store.mjs verify
printf '%s\n' "$issuer"
