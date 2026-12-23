#!/bin/sh
set -eu
umask 077
: "${BB_DATA:?Set BB_DATA to an existing ByteBridge data directory}"
test -s "$BB_DATA/market.sqlite"
test -s "$BB_DATA/issuer.pem"
# Validate before store.mjs opens the database and migrates a legacy copy.
node pilot/backup-key.mjs >/dev/null
base=${BB_BACKUPS:-/var/lib/bytebridge-backups}
case "$base" in /*) ;; *) exit 2;; esac
dest="$base/$(date -u +%Y%m%dT%H%M%S.%NZ)"
node pilot/store.mjs backup "$dest"
subscription=$(node pilot/backup-key.mjs)
test "$subscription" = "$(BB_DATA="$dest" node pilot/backup-key.mjs)"
BB_DATA="$dest" node pilot/store.mjs verify
issuer=$(node pilot/store.mjs fingerprint)
test "$issuer" = "$(BB_DATA="$dest" node pilot/store.mjs fingerprint)"
printf '%s\n' "Verified $dest"
status(){
 printf '{"time":%s,"remote":%s,"restored":%s}\n' "$(date +%s000)" "$1" "$2" >"$BB_DATA/backup-status.tmp"
 mv "$BB_DATA/backup-status.tmp" "$BB_DATA/backup-status.json"
}
status false false
if [ -n "${BB_ORIGIN:-}" ];then
 host=${BB_ORIGIN#https://}
 if expiry=$(timeout 12 openssl s_client -connect "$host:443" -servername "$host" -verify_hostname "$host" -verify_return_error </dev/null 2>/dev/null | openssl x509 -enddate -noout 2>/dev/null);then
  date -d "${expiry#notAfter=}" +%s000 >"$BB_DATA/tls-expiry"
 else
  : >"$BB_DATA/tls-expiry"
  echo 'TLS expiry unavailable' >&2
 fi
fi
if [ -n "${RESTIC_REPOSITORY:-}" ];then
 # Stable archive paths, exact snapshot ID. Never trust a previous "latest".
 scratch=$(mktemp -d "$base/.check.XXXXXXXX")
 trap 'rm -rf -- "$scratch"' EXIT
 (cd "$dest"; restic --no-cache --json backup --tag bytebridge market.sqlite issuer.pem subscription-key.pem) >"$scratch/events"
 id=$(node --input-type=module - "$scratch/events" <<'JS'
import {readFileSync} from "node:fs"
const events=readFileSync(process.argv[2],"utf8").trim().split("\n").map(line=>JSON.parse(line))
const id=events.find(e=>e.message_type==="summary")?.snapshot_id
if(!/^[a-f0-9]{8,64}$/.test(id))throw Error("Missing snapshot ID")
console.log(id)
JS
 )
 status true false
 BB_EXPECTED_ISSUER="$issuer" BB_EXPECTED_SUBSCRIPTION="$subscription" sh pilot/restore.sh "$id" "$scratch/restored"
 status true true
elif [ "${BB_REQUIRE_REMOTE:-0}" = 1 ];then
 echo 'Missing RESTIC_REPOSITORY' >&2
 exit 1
fi
