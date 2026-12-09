#!/usr/bin/env bash
# Publish a local HTML file to the ICON attendance app on GitHub Pages.
#
#   ./publish.sh path/to/index.html ["commit message"]
#
# Token: taken from $GITHUB_TOKEN, else from the file at $GITHUB_TOKEN_FILE
# (default: the vault copy of «GitHub PAT (icon attendance)»). The token is
# never printed.
#
# What it does: PUTs the file to index.html on main, removes index.html.txt if
# it is still in the repo, then polls the live site until it serves the same
# bytes (sha256).
set -euo pipefail

FILE="${1:?usage: publish.sh <file.html> [commit message]}"
MSG="${2:-Deploy $(date -u +%Y-%m-%dT%H:%M:%SZ)}"
REPO="safty-meals-33322/icon-attendance"
BRANCH="main"
SITE="https://safty-meals-33322.github.io/icon-attendance/"
API="https://api.github.com/repos/$REPO/contents"

[ -f "$FILE" ] || { echo "no such file: $FILE" >&2; exit 1; }

TOKEN="${GITHUB_TOKEN:-}"
if [ -z "$TOKEN" ]; then
  TF="${GITHUB_TOKEN_FILE:-/home/sandbox/.vault/github-pat-icon-attendance-fceae0/password}"
  [ -f "$TF" ] || { echo "token file missing: $TF (set GITHUB_TOKEN or GITHUB_TOKEN_FILE)" >&2; exit 1; }
  TOKEN="$(cat "$TF")"
fi
AUTH=(-H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28")

sha_of() { curl -sS "${AUTH[@]}" "$API/$1?ref=$BRANCH" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("sha",""))' 2>/dev/null || true; }

WANT=$(sha256sum "$FILE" | cut -d' ' -f1)
SIZE=$(stat -c %s "$FILE")
echo "publishing $FILE ($SIZE bytes, sha256 $WANT)"

CUR=$(sha_of index.html)
FILE_ARG="$FILE" MSG_ARG="$MSG" CUR_ARG="$CUR" BRANCH_ARG="$BRANCH" python3 - <<'PY' > /tmp/publish_payload.json
import base64, json, os
p = {"message": os.environ["MSG_ARG"], "content": base64.b64encode(open(os.environ["FILE_ARG"],"rb").read()).decode(), "branch": os.environ["BRANCH_ARG"]}
if os.environ["CUR_ARG"]:
    p["sha"] = os.environ["CUR_ARG"]
print(json.dumps(p))
PY

CODE=$(curl -sS -o /tmp/publish_put.json -w '%{http_code}' -X PUT "${AUTH[@]}" -H 'Content-Type: application/json' \
  --data-binary @/tmp/publish_payload.json "$API/index.html")
if [ "$CODE" != "200" ]; then echo "PUT index.html failed: HTTP $CODE" >&2; cat /tmp/publish_put.json >&2; exit 1; fi
python3 -c 'import json;d=json.load(open("/tmp/publish_put.json"));print("commit",d["commit"]["sha"],d["content"]["size"],"bytes")'

TXT_SHA=$(sha_of index.html.txt)
if [ -n "$TXT_SHA" ]; then
  CODE=$(curl -sS -o /tmp/publish_del.json -w '%{http_code}' -X DELETE "${AUTH[@]}" -H 'Content-Type: application/json' \
    -d "{\"message\":\"Remove index.html.txt (published as index.html)\",\"sha\":\"$TXT_SHA\",\"branch\":\"$BRANCH\"}" "$API/index.html.txt")
  [ "$CODE" = "200" ] && echo "removed index.html.txt" || { echo "DELETE index.html.txt failed: HTTP $CODE" >&2; cat /tmp/publish_del.json >&2; exit 1; }
fi

echo "waiting for the live site to serve $WANT"
for i in $(seq 1 30); do
  GOT=$(curl -sS "$SITE?cb=$(date +%s%N)" | sha256sum | cut -d' ' -f1)
  if [ "$GOT" = "$WANT" ]; then echo "live now serves sha256 $WANT"; exit 0; fi
  echo "  attempt $i: live sha256 ${GOT:0:12}"; sleep 10
done
echo "timed out waiting for Pages; check https://github.com/$REPO/actions" >&2
exit 1
