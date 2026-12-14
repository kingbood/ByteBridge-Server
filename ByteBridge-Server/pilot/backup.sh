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
