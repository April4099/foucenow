#!/usr/bin/env bash
# FocusNow v1.24.1 发布脚本
set -e
REL_DIR="/c/Users/april/AppData/Local/Temp/fn_build"
VERSION="1.24.1"
TAG="v$VERSION"
GH="https://api.github.com/repos/April4099/foucenow"
TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill 2>/dev/null | sed -n 's/^password=//p' | tr -d '\r')
if [ -z "$TOKEN" ]; then echo "未找到 GitHub token"; exit 1; fi
AUTH="Authorization: Bearer $TOKEN"

NOTES_B64='IyMjIPCfqbkg5L+u5aSN5rWF6Imy6Ieq5a6a5LmJ6YWN6Imy5LiL5paH5a2X55yL5LiN5riFCgrpgInkuoblvojmtYXnmoTkuLvoibLvvIjmr5TlpoLmtYXnu7/vvInml7bvvIzkvqfmoI/pgInkuK3pobnnrYnlpITmloflrZflkozog4zmma/lh6DkuY7lkIzoibLigJTigJTov5nmrKHliqDkuobkuIDlsYLlj6/or7vmgKflrojmiqTjgIIKCi0gKirkuLvoibIv5by66LCD6Imy5b2T5paH5a2X55So5pe26Ieq5Yqo6LCD5rex5oiW6LCD5LquKirvvJrmjInlvZPliY3mmI7mmpfmqKHlvI/mjqjnrpfmn5PoibLlkI7nmoTnnJ/lrp7lupXoibLvvIznm7TliLDlr7nmr5TluqYg4omlIDQuNe+8iFdDQUcgQUHvvInjgILkvqfmoI/pgInkuK3pobnjgIHlvr3nq6DjgIHmjInpkq7mgqzlgZzjgIHkuJPms6jkvY3lsI/moIfnrb7nrYkgNDMg5aSE5Li76Imy5paH5a2X5YWo6YOo5Y+X55uK44CCCi0gKirmraPmlofkuInmoaPmloflrZfkuZ/lj5fkv53miqQqKu+8muW6leiJsuiiq+afk+a1k+WQju+8jOasoeimgeaWh+Wtl+WSjOW8seWMluaWh+Wtl+S8muiHquWKqOWKoOa3se+8jOS4jeWGjeWPkeeBsOOAggotICoq5bqV6Imy5rWT5bqm5bCB6aG2KirvvJrkvqfmoI/jgIHljaHniYfov5nnsbvmnInmraPmlofnmoTlpKfpnaLnp6/lupXmlLnnlKjmm7Tkv53lrojnmoTkuIrpmZDvvIgyMCXvvInvvIzkvqfmoI/pgInkuK3pobnlupXoibLlm7rlrpogMTYlIOS4u+iJsu+8jOS4jeWGjemaj+iJsuiwg+W8uuW6puWPmOa1k+OAggoK5a6e5rWL5rWF57KJ5b2p57u/44CB5rex5aKo57u/44CB5rex6Imy5qih5byP562J5Zy65pmv77yMOSDlpITlhbPplK7mloflrZflr7nmr5Tluqblhajpg6jovr7moIfjgIIK'
BODY_JSON=$(echo "$NOTES_B64" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{process.stdout.write(JSON.stringify(Buffer.from(d.trim(),"base64").toString("utf8")))})')
UPLOAD_URL=$(curl -s -H "$AUTH" "$GH/releases/tags/$TAG" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{console.log((JSON.parse(d).upload_url||"").replace("{?name,label}","?name="))}catch(e){console.log("")}})' || true)
if [ -n "$UPLOAD_URL" ]; then
  REL_ID=$(curl -s -H "$AUTH" "$GH/releases/tags/$TAG" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{console.log(JSON.parse(d).id||"")}catch(e){console.log("")}})')
  if [ -n "$REL_ID" ]; then curl -s -X DELETE -H "$AUTH" "$GH/releases/$REL_ID" >/dev/null; fi
  git -c http.version=HTTP/1.1 push origin ":refs/tags/$TAG" 2>/dev/null || true
  sleep 2
fi
CREATE=$(curl -s -X POST -H "$AUTH" -H "Content-Type: application/json" "$GH/releases" \
  -d "{\"tag_name\":\"$TAG\",\"name\":\"FocusNow $VERSION\",\"body\":$BODY_JSON,\"draft\":false,\"prerelease\":false}")
UPLOAD_URL=$(echo "$CREATE" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{console.log((JSON.parse(d).upload_url||"").replace("{?name,label}","?name="))}catch(e){console.log("")}})')
if [ -z "$UPLOAD_URL" ]; then echo "创建 release 失败"; echo "$CREATE"; exit 1; fi
upload() {
  local f="$1" name=$(basename "$1")
  echo "上传 $name ..."
  curl -s --retry 5 --retry-delay 2 --connect-timeout 30 --max-time 900 -X POST \
    -H "$AUTH" -H "Content-Type: application/octet-stream" \
    --data-binary @"$f" "$UPLOAD_URL$name" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const o=JSON.parse(d);console.log("  状态: "+(o.state||"unknown"))}catch(e){console.log("  无响应")}})'
}
upload "$REL_DIR/FocusNow-Setup-$VERSION.exe"
upload "$REL_DIR/FocusNow-Setup-$VERSION.exe.blockmap"
upload "$REL_DIR/latest.yml"
echo "核验 assets ..."
curl -s -H "$AUTH" "$GH/releases/tags/$TAG" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const o=JSON.parse(d);const a=o.assets||[];console.log(a.map(x=>"  "+x.name+" "+x.state+" "+x.size).join("\n"));const need=["FocusNow-Setup-1.24.1.exe","FocusNow-Setup-1.24.1.exe.blockmap","latest.yml"];const ok=need.every(n=>a.some(x=>x.name===n&&x.state==="uploaded"));console.log(ok?"ASSETS_OK":"ASSETS_MISSING");process.exit(ok?0:1)})'
echo "✅ v$VERSION 发布完成"
