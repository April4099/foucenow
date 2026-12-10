#!/usr/bin/env bash
# FocusNow v1.24.3 发布脚本
set -e
REL_DIR="/c/Users/april/AppData/Local/Temp/fn_build"
VERSION="1.24.3"
TAG="v$VERSION"
GH="https://api.github.com/repos/April4099/foucenow"
TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill 2>/dev/null | sed -n 's/^password=//p' | tr -d '\r')
if [ -z "$TOKEN" ]; then echo "未找到 GitHub token"; exit 1; fi
AUTH="Authorization: Bearer $TOKEN"

NOTES_B64='IyMjIPCfqbkg5L+u5aSN44CM5pu05paw5LiN5LqG44CN77ya5pu05paw5qOA5p+l5LiN5YaN5oCVIEdpdEh1YiDpmZDmtYEKCuS5i+WJjeabtOaWsOajgOafpeWPqui1sCBhcGkuZ2l0aHViLmNvbSDkuIDmnaHpgJrpgZPvvIzogIzlroPmnKrnmbvlvZXphY3pop3lj6rmnIkgNjAg5qyhL+Wwj+aXtuOAgeaMieWHuuWPoyBJUCDorqHigJTigJTlkIzkuIDmnaHlrr3luKbkuIvliKvnmoTova/ku7bkuIDnlKjlsLHmiorphY3pop3lkIPlhYnvvIzmo4Dmn6Xmm7TmlrDnm7TmjqUgNDAz77yM5LqO5piv44CM54K55LqG5rKh5Y+N5bqUIC8g6YeN5ZCv5Lmf5LiN5by556qX44CN44CCCgotICoq5aSa6YCa6YGT5qOA5p+lKirvvJphcGkuZ2l0aHViLmNvbSDihpIgZ2gtcHJveHkgLyBnaGZhc3Qg6ZWc5YOP5Luj55CGIOKGkiBHaXRIdWIg572R6aG16YeN5a6a5ZCR77yI5LiN5raI6ICXIEFQSSDphY3pop3vvInihpIg5LiK5qyh5oiQ5Yqf55qE5pys5Zyw57yT5a2Y77yM5Lu75L2V5LiA5p2h6YCa5bCx6IO95pu05paw44CCCi0gKirlhZzlupXkuZ/og73kuIvovb0qKu+8mui1sOe9kemhteWFnOW6leaXtuaLv+S4jeWIsOaWh+S7tuWkp+Wwj++8jOS8mueUqCBIRUFEIOihpem9kO+8m+Wkp+Wwj+S7jeacquefpeaXtuaMieOAjOa1geato+W4uOe7k+adnyArIOS9k+enryA+IDUwTULjgI3liKTlrprlrozmiJDvvIzkuI3kvJrljaHlnKggMCXjgIIKLSAqKuS6i+S7tuS4jeWGjeS4oioq77ya5Li76L+b56iL5pS55oiQ5LqL5Lu26Zif5YiX77yM5riy5p+T56uv5ZCv5Yqo5ZCO5YaN6KGl5ouJ5Lik5qyh77yIMCAvIDIuNSAvIDYg56eS77yJ77yM5L+u5o6J44CM5q+P5qyh6YeN5ZCv6YO96LCD5LiN6LW35paw5by556qX44CN44CCCi0gKirjgIzmm7TmlrDlrozmiJDjgI3lvLnnqpfkv67lpb0qKu+8muS7peWJjeabtOaWsOivtOaYjuaWh+S7tuWcqOOAjOi/mOayoeijheS4iuOAjeeahOmCo+asoeWQr+WKqOWwseiiq+ivu+i1sOWIoOaOie+8jOijheWujOmHjeWQr+iHqueEtuayoeW+l+W8ue+8m+eOsOWcqOWPquacieehruiupOijheWIsOivpeeJiOacrOaJjea2iOi0ueOAggotIOWQr+WKqOiHquWKqOajgOafpeWksei0peaXtue7meS4gOadoei9u+aPkOekuu+8jOS4jeWGjeWujOWFqOmdmem7mOOAggoKPiDlpoLmnpzkvaDljaHlnKjml6fniYjmnKzmm7TmlrDkuI3kuobvvJpHaXRIdWIg6ZmQ5rWB57qmIDIwOjIwIOaBouWkje+8m+S5n+WPr+S7peebtOaOpeWPjOWHu+ahjOmdouS4iueahOWuieijheWMheaJi+WKqOijhe+8jOS5i+WQjueahOabtOaWsOWwseiDvei1sOWkmumAmumBk+S6huOAggo='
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
curl -s -H "$AUTH" "$GH/releases/tags/$TAG" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const o=JSON.parse(d);const a=o.assets||[];console.log(a.map(x=>"  "+x.name+" "+x.state+" "+x.size).join("\n"));const need=["FocusNow-Setup-1.24.3.exe","FocusNow-Setup-1.24.3.exe.blockmap","latest.yml"];const ok=need.every(n=>a.some(x=>x.name===n&&x.state==="uploaded"));console.log(ok?"ASSETS_OK":"ASSETS_MISSING");process.exit(ok?0:1)})'
echo "✅ v$VERSION 发布完成"
