#!/usr/bin/env bash
# FocusNow v1.25.0 发布脚本
set -e
REL_DIR="/c/Users/april/AppData/Local/Temp/fn_build"
VERSION="1.25.0"
TAG="v$VERSION"
GH="https://api.github.com/repos/April4099/foucenow"
TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill 2>/dev/null | sed -n 's/^password=//p' | tr -d '\r')
if [ -z "$TOKEN" ]; then echo "未找到 GitHub token"; exit 1; fi
AUTH="Authorization: Bearer $TOKEN"

NOTES_B64='IyMjIPCfjqgg5by66LCD6Imy55yf5q2j5Y+C5LiO55WM6Z2iCgrkuYvliY3lvLrosIPoibLlj6rlnKggMTUg5aSE5L2O6aKR5L2N572u5Ye6546w77yI5L2O5LyY5YWI57qn5b6956ug44CB5LyR5oGv5ZyG546v44CB5pel5Y6GIDNweCDlsI/ngrnvvInvvIzml6XluLjkvb/nlKjlh6DkuY7nnIvkuI3liLDjgILov5nmrKHmiorlroPmlL7liLDpq5jpopHjgIHlpKfpnaLnp6/nmoTkvY3nva7jgIIKCi0gKirluLjpqbvlj6/op4EqKu+8muS+p+agj+mAieS4remhueW3puS+p+erluadoeOAgUxvZ28g5Zu+5qCH44CB5Zub5Liq6L+b5bqm546v55qE6L2o6YGT44CB6Zeu5YCZ5Y2h57uf6K6h5Y2h5LiK6L655qGG44CB5Yy65Z2X5qCH6aKY56uW5p2h44CB44CM6L+b6KGM5LitL+mihOS8sOOAjeW+veeroOOAgeaXpeWOhuS7iuaXpeaPj+i+ueOAgeeDreWKm+WbvuacgOmrmOaho+OAggotICoq5Lqk5LqS5Y+N6aaIKirvvJrovpPlhaXmoYbogZrnhKbjgIHmrKHmjInpkq7mgqzlgZzjgIHlvIDlhbPlvIDlkK/lpJblnIjjgIHlkb3ku6TpnaLmnb/pgInkuK3pobnjgIHml6XorrDlv4Pmg4XpgInkuK3jgIHmu5rliqjmnaHmgqzlgZzjgIHmj5DnpLrmnaHlt6bovrnmoYbvvIzpg73mlLnnlKjlvLrosIPoibLjgIIKLSAqKuWbvuihqOS4juaCrOa1rumSnyoq77yaMzAg5aSp6LaL5Yq/6YeM44CM5LuK5aSp44CN5ZKM44CM5pyA6auY55qE5LiA5aSp44CN55So5by66LCD6Imy77yb5oKs5rWu5LiT5rOo6ZKf55qE5LyR5oGv6Zi25q615LiN5YaN5YaZ5q2757u/L+iTne+8jOi3n+maj+S4u+eql+WPo+W8uuiwg+iJsuOAggotICoq6Ieq5a6a5LmJ6YWN6Imy5LiL5Y2h54mH5bqV6Imy5bim5by66LCD6ImyKirvvJrpl67lgJnljaHjgIHkuJPms6jkvY3ljaHjgIHmsonmtbjmoaPmiYDmnInljaHniYfpg73mmK/kuLvoibIr5by66LCD6Imy5re35Ye655qE57qv6Imy77yI5LiN5Y+g5riQ5Y+Y77yJ44CCCi0gKirlhoXnva7nmq7ogqTlkIzmoLflj6/or7sqKu+8mjgg5aWX5YaF572u55qu6IKk5Lmf5Lya5oyJ5piO5pqX5qih5byP566X5by66LCD6Imy5aKo6Imy77yM5by66LCD6Imy5b2T5paH5a2X55So5pe25L+d6K+B5a+55q+U5bqmIOKJpSA0LjXjgIIKCuW8uuiwg+iJsuWcqOagt+W8j+ihqOS4reeahOS9v+eUqOS7jiAxNSDlpITlop7liqDliLAgNTMg5aSE44CCCg=='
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
curl -s -H "$AUTH" "$GH/releases/tags/$TAG" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const o=JSON.parse(d);const a=o.assets||[];console.log(a.map(x=>"  "+x.name+" "+x.state+" "+x.size).join("\n"));const need=["FocusNow-Setup-1.25.0.exe","FocusNow-Setup-1.25.0.exe.blockmap","latest.yml"];const ok=need.every(n=>a.some(x=>x.name===n&&x.state==="uploaded"));console.log(ok?"ASSETS_OK":"ASSETS_MISSING");process.exit(ok?0:1)})'
echo "✅ v$VERSION 发布完成"
