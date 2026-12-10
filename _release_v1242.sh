#!/usr/bin/env bash
# FocusNow v1.24.2 发布脚本
set -e
REL_DIR="/c/Users/april/AppData/Local/Temp/fn_build"
VERSION="1.24.2"
TAG="v$VERSION"
GH="https://api.github.com/repos/April4099/foucenow"
TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill 2>/dev/null | sed -n 's/^password=//p' | tr -d '\r')
if [ -z "$TOKEN" ]; then echo "未找到 GitHub token"; exit 1; fi
AUTH="Authorization: Bearer $TOKEN"

NOTES_B64='IyMjIPCfjqgg6Ieq5a6a5LmJ6YWN6Imy5pS55oiQ57qv6ImyCgrkuIrkuIDniYjkuLrkuobjgIzmn5PoibLmm7TmmI7mmL7jgI3lj6DkuobkuI3lsJHmuJDlj5jvvIznnIvotbfmnaXkuI3lpJ/lubLlh4DigJTigJTov5nmrKHoh6rlrprkuYnphY3oibLkuIvlhajpg6jmlLnmiJDnuq/oibLjgIIKCi0g5L6n5qCP44CB5Y2h54mH44CB6Zeu5YCZ5Y2h44CB5LiT5rOo5L2N5Y2h54mH57uf5LiA55So5Li76Imy5re35Ye655qE57qv6Imy5bqV77yM5LiN5YaN5pyJ5LiK5LiLL+W3puWPs+a4kOWPmOOAggotIOayiea1uOaho+WOu+aOieS6huiDjOaZr+S4iueahOW+hOWQkeWFieaZleOAggotIExvZ28g5qCH6aKY44CB5oiQ6ZW/6L+b5bqm5p2h44CB5pu05paw6L+b5bqm5p2h5Lmf5pS55oiQ57qv6Imy5Li76Imy44CCCi0g5paH5a2X5Y+v6K+75oCn5a6I5oqk5L+d5oyB5LiN5Y+Y77ya5Li76Imy5b2T5paH5a2X55So5pe26Ieq5Yqo6LCD5rexL+iwg+S6ru+8jDkg5aSE5YWz6ZSu5paH5a2X5a+55q+U5bqm5a6e5rWL5YWo6YOoIOKJpSA0LjXjgIIKCuiHquWumuS5iemFjeiJsuS4i+mhtemdouWGheW3suaXoOS7u+S9lea4kOWPmOWFg+e0oOOAggo='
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
curl -s -H "$AUTH" "$GH/releases/tags/$TAG" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const o=JSON.parse(d);const a=o.assets||[];console.log(a.map(x=>"  "+x.name+" "+x.state+" "+x.size).join("\n"));const need=["FocusNow-Setup-1.24.2.exe","FocusNow-Setup-1.24.2.exe.blockmap","latest.yml"];const ok=need.every(n=>a.some(x=>x.name===n&&x.state==="uploaded"));console.log(ok?"ASSETS_OK":"ASSETS_MISSING");process.exit(ok?0:1)})'
echo "✅ v$VERSION 发布完成"
