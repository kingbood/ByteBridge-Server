#!/bin/sh
set -eu
umask 077
: "${BB_DATA:?Set BB_DATA to an existing ByteBridge data directory}"
test -s "$BB_DATA/market.sqlite"
test -s "$BB_DATA/issuer.pem"
dest="${BB_BACKUPS:-/var/lib/bytebridge-backups}/$(date -u +%Y%m%dT%H%M%SZ)"
node pilot/store.mjs backup "$dest"
BB_DATA="$dest" node pilot/store.mjs verify
printf '%s\n' "Verified $dest"
status(){
 printf '{"time":%s,"remote":%s}\n' "$(date +%s000)" "$1" >"$BB_DATA/backup-status.tmp"
 mv "$BB_DATA/backup-status.tmp" "$BB_DATA/backup-status.json"
}
status false
if [ -n "${BB_ORIGIN:-}" ];then
 host=${BB_ORIGIN#https://}
 if expiry=$(timeout 12 openssl s_client -connect "$host:443" -servername "$host" -verify_hostname "$host" -verify_return_error </dev/null 2>/dev/null | openssl x509 -enddate -noout 2>/dev/null);then
  date -d "${expiry#notAfter=}" +%s000 >"$BB_DATA/tls-expiry"
 fi
fi
if [ -n "${RESTIC_REPOSITORY:-}" ];then
 (cd "$dest"; restic --no-cache backup --tag bytebridge .)
 status true
fi
