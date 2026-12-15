#!/bin/bash
# New Ubuntu 24.04 host or an existing installation created by this script.
set -euo pipefail
cd "$(dirname "$0")/.."
domain=${1:?DNS name}
[[ "$domain" =~ ^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$ && "$domain" != *..* ]]
base=/opt/bytebridge
data=/var/lib/bytebridge
link=$base/current
old=$(readlink "$link" || true)
if [[ ${2:-} == rollback ]];then
 target=$(readlink -e "$base/previous")
else
 test -s ByteBridge-Setup.exe
 test -s tester-release.json
 if [[ ${2:-} != check ]];then
  test "$(id -u)" = 0
  if [[ -z "$old" ]];then
   for f in /etc/bytebridge.env /etc/caddy/Caddyfile "$data/market.sqlite" /etc/systemd/system/bytebridge.service;do
    if [[ -e "$f" ]];then echo "Existing installation: $f";exit 1;fi
   done
   apt-get update
   apt-get install -y caddy curl openssl restic nodejs npm
   if ! /usr/bin/node -e 'process.exit(+process.versions.node.split(".")[0]===24?0:1)';then
    npm install --prefix /opt/bytebridge-runtime --no-audit --no-fund node@24
   fi
   id bytebridge >/dev/null 2>&1 || useradd --system --user-group --home-dir "$data" --shell /usr/sbin/nologin bytebridge
  fi
 fi
fi
export PATH="/opt/bytebridge-runtime/node_modules/.bin:$PATH"
runtime=$(command -v node)
verify(){
 node --input-type=module - "$domain" <<'JS'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const m=JSON.parse(readFileSync('tester-release.json'))
assert.equal(process.versions.node.split('.')[0],'24')
assert.equal(m.origin,'https://'+process.argv[2],'Tester domain mismatch')
assert.equal(m.version,JSON.parse(readFileSync('package.json')).version)
assert.equal(m.sha256,createHash('sha256').update(readFileSync('ByteBridge-Setup.exe')).digest('hex'))
JS
 node --test pilot/check.mjs
}
if [[ ${2:-} == rollback ]];then
 (cd "$target";verify)
else
 verify
 [[ ${2:-} != check ]] || exit 0
 mkdir -p "$base/releases"
 target=$(mktemp -d "$base/releases/vXXXXXXXX")
 for f in app drizzle public pilot licenses package.json ByteBridge-Setup.exe tester-release.json ByteBridge-3D.html method.html;do
  cp -R "$f" "$target/"
 done
 if [[ -d updates ]]; then cp -R updates "$target/"; fi
 test ! -d "$target/pilot/private"
 chmod -R a+rX "$target"
fi
if [[ -n "$old" ]];then
 grep -Fxq "BB_ORIGIN=https://$domain" /etc/bytebridge.env
 systemctl start bytebridge-backup.service
 ln -sfn "$old" "$base/previous"
else
 printf '%s\n' "BB_ORIGIN=https://$domain" "BB_DATA=$data" "BB_SETUP=$link/ByteBridge-Setup.exe" >/etc/bytebridge.env
 chmod 600 /etc/bytebridge.env
 sed "s/beta.example.ru/$domain/g" pilot/Caddyfile.example >/etc/caddy/Caddyfile
 caddy validate --config /etc/caddy/Caddyfile
fi
activate(){
 ln -sfn "$1" "$base/next"
 mv -Tf "$base/next" "$link"
 for file in "$link"/pilot/bytebridge*.service;do
  sed -e "s|/opt/bytebridge|$link|g" -e "s|/usr/bin/node|$runtime|g" -e "/^EnvironmentFile=/a Environment=PATH=$(dirname "$runtime"):/usr/bin:/bin" "$file" >"/etc/systemd/system/$(basename "$file")" || return 1
 done
 install -m644 "$link/pilot/bytebridge-backup.timer" /etc/systemd/system/
 systemctl daemon-reload && systemctl restart bytebridge && curl --retry 8 --retry-connrefused --retry-delay 1 -fsS -H "Host: $domain" http://127.0.0.1:39141/health
}
if ! activate "$target";then
 if [[ -n "$old" ]];then activate "$old";fi
 exit 1
fi
systemctl enable --now bytebridge bytebridge-backup.timer caddy
systemctl reload caddy
curl --retry 8 --retry-all-errors --retry-delay 4 -fsS "https://$domain/health"
systemctl start bytebridge-backup.service
