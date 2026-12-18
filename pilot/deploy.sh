#!/bin/bash
# New, dedicated Ubuntu 24.04 host or an existing installation created by this script.
set -euo pipefail
umask 022
cd "$(dirname "$0")/.."
domain=${1:?DNS name}
mode=${2:-install}
case "$mode" in install|check|rollback) ;; *) echo "Use check, install or rollback" >&2;exit 2;; esac
[[ "$domain" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ && ${#domain} -le 253 ]]
base=/opt/bytebridge
data=/var/lib/bytebridge
link=$base/current
old=$(readlink -e "$link" || true)
if [[ $mode != check ]];then
 test "$(id -u)" = 0
 exec 9>/run/bytebridge-deploy.lock
 flock -n 9 || { echo "Deploy already running" >&2;exit 1; }
 old=$(readlink -e "$link" || true)
fi
if [[ $mode == rollback ]];then
 target=$(readlink -e "$base/previous")
 [[ $target == "$base"/releases/* && -n "$old" ]]
else
 test -s ByteBridge-Setup.exe
 test -s tester-release.json
 test -s updates/stable.json
 if [[ $mode != check && -z "$old" ]];then
  for f in /etc/bytebridge.env /etc/caddy/Caddyfile "$data/market.sqlite" /etc/systemd/system/bytebridge.service "$link";do
   if [[ -e "$f" || -L "$f" ]];then echo "Existing installation: $f";exit 1;fi
  done
  apt-get update
  apt-get install -y curl openssl restic nodejs npm
  if ! /usr/bin/node -e 'process.exit(+process.versions.node.split(".")[0]===24?0:1)';then
   npm install --prefix /opt/bytebridge-runtime --no-audit --no-fund node@24
  fi
 fi
fi
export PATH="/opt/bytebridge-runtime/node_modules/.bin:$PATH"
runtime=$(command -v node)
verify(){
 node --input-type=module - "$domain" <<'JS'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const m=JSON.parse(readFileSync('tester-release.json'))
assert.equal(process.versions.node.split('.')[0],'24')
assert.equal(m.origin,'https://'+process.argv[2],'Tester domain mismatch')
assert.match(m.version,/^\d+\.\d+\.\d+$/)
assert.equal(m.version,JSON.parse(readFileSync('package.json')).version)
const hash=data=>createHash('sha256').update(data).digest('hex')
assert.equal(m.sha256,hash(readFileSync('ByteBridge-Setup.exe')))
// Transport integrity only. The Windows updater verifies the Sigstore signature.
const signed=JSON.parse(readFileSync('updates/stable.json'))
assert.ok(signed.bundle?.messageSignature?.signature && signed.bundle?.verificationMaterial)
const manifest=JSON.parse(Buffer.from(signed.payload,'base64'))
assert.equal(manifest.channel,'stable')
assert.equal(manifest.origin,m.origin+'/')
assert.equal(manifest.version,m.version)
assert.ok(manifest.files.some(f=>f.path==='ByteBridge.exe'))
for(const f of manifest.files){
 assert.match(f.sha256,/^[a-f0-9]{64}$/)
 const object=gunzipSync(readFileSync('updates/objects/'+f.sha256+'.bin'),{maxOutputLength:256*1024*1024})
 assert.equal(object.length,f.size)
 assert.equal(hash(object),f.sha256)
}
JS
 node --test pilot/check.mjs
}
if [[ $mode == rollback ]];then
 (cd "$target";verify)
else
 verify
 [[ $mode != check ]] || exit 0
 test ! -e pilot/private
 mkdir -p "$base/releases"
 target=$(mktemp -d "$base/releases/vXXXXXXXX")
 for f in app drizzle public pilot licenses package.json ByteBridge-Setup.exe tester-release.json ByteBridge-3D.html method.html updates;do
  cp -R "$f" "$target/"
 done
 test -z "$(find "$target" -type l -print -quit)"
 chmod -R a+rX,go-w "$target"
fi
if [[ -n "$old" ]];then
 [[ "$old" == "$base"/releases/* ]]
 grep -Fxq "BB_ORIGIN=https://$domain" /etc/bytebridge.env
 systemctl start bytebridge-backup.service
else
 apt-get install -y caddy
 id bytebridge >/dev/null 2>&1 || useradd --system --user-group --home-dir "$data" --shell /usr/sbin/nologin bytebridge
 install -m600 /dev/null /etc/bytebridge.env
 printf '%s\n' "BB_ORIGIN=https://$domain" "BB_DATA=$data" "BB_SETUP=$link/ByteBridge-Setup.exe" >/etc/bytebridge.env
 sed "s/beta.example.ru/$domain/g" pilot/Caddyfile.example >/etc/caddy/Caddyfile
 caddy validate --config /etc/caddy/Caddyfile
fi
activate(){
 ln -sfn "$1" "$base/next" || return 1
 mv -Tf "$base/next" "$link" || return 1
 for file in "$link"/pilot/bytebridge*.service;do
  sed -e "s|/opt/bytebridge|$link|g" -e "s|/usr/bin/node|$runtime|g" -e "/^EnvironmentFile=\/etc\/bytebridge.env/a Environment=PATH=$(dirname "$runtime"):/usr/bin:/bin" "$file" >"/etc/systemd/system/$(basename "$file")" || return 1
 done
 install -m644 "$link/pilot/bytebridge-backup.timer" /etc/systemd/system/ || return 1
 systemctl daemon-reload && systemctl restart bytebridge && curl --retry 8 --retry-connrefused --retry-delay 1 --max-time 10 -fsS -H "Host: $domain" http://127.0.0.1:39141/health
}
if ! activate "$target";then
 if [[ -n "$old" ]];then activate "$old";fi
 exit 1
fi
if [[ -n "$old" ]];then ln -sfn "$old" "$base/previous";fi
systemctl enable --now bytebridge bytebridge-backup.timer caddy
systemctl reload caddy
systemctl start bytebridge-backup.service
curl --retry 8 --retry-all-errors --retry-delay 4 --max-time 10 -fsS "https://$domain/health" | grep -F '"ok":true'
published=$(curl -fsS --max-time 15 "https://$domain/tester-release.json")
node -e 'require("node:assert/strict").equal(JSON.parse(process.argv[1]).version,require(process.argv[2]).version)' "$published" "$link/tester-release.json"
