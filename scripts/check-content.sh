#!/usr/bin/env bash
set -euo pipefail

base=${1:-http://127.0.0.1:3000}
base=${base%/}
case "$base" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *) printf '%s\n' 'Run this check against a local next dev or next start server.' >&2; exit 1 ;;
esac

slug="smoke-post-$$"
dir="content/blog/$slug"
mkdir "$dir"
trap 'rm -r -- "$dir"' EXIT
mkdir "$dir/images"
cp components/icons/avatar.png "$dir/images/test.png"

write_post() {
  cat > "$dir/index.pending" <<EOF
---
publishedAt: '2026-02-30'
tags: [WebGL]
---
~~~md
# Title inside a code example
~~~

$1
====================

[跳到小节](#smoke-heading) · [返回文章顶部](#article-top) · 脚注[^sample]

## Smoke heading

![测试图](./images/test.png)

\`\`\`tsx title="demo.tsx" {1}
const value = ${2:-42}
\`\`\`

[^sample]: 脚注正文
EOF
  TZ=UTC touch -t 202604191200 "$dir/index.pending"
  mv "$dir/index.pending" "$dir/index.md"
}

expect() {
  local route=$1 pattern=$2
  response=$(curl -fsS "$base$route")
  [[ $response == *"$pattern"* ]] || { printf 'Missing %s in %s\n' "$pattern" "$route" >&2; exit 1; }
}

status() { curl -sS -o /dev/null -w '%{http_code}' "$base$1"; }

write_post 'Content smoke title A'
response=$(curl -fsS "$base/")
[[ $response != *"$slug"* ]] || { printf '%s\n' 'Homepage included the blog search index.' >&2; exit 1; }
expect /blog 'Content smoke title A'
expect /api/blog-search 'Content smoke title A'
expect "/blog/$slug" '>Content smoke title A</h1>'
[[ $response != *'id="section-content-smoke-title-a"'* ]] || {
  printf '%s\n' 'Fallback title was repeated in the article body.' >&2; exit 1
}
expect "/blog/$slug" 'name="description" content="跳到小节'
expect "/blog/$slug" 'Title inside a code example'
expect "/blog/$slug" 'data-variant="highlighted"'
expect "/blog/$slug" "blog-assets/$slug/images/test.png"
expect /api/blog-search 'WebGL'
expect "/blog/$slug" 'dateTime="2026-04-19"'
expect "/blog/$slug" 'href="#section-smoke-heading"'
expect "/blog/$slug" 'href="#article-top"'
expect "/blog/$slug" 'href="#user-content-fn-sample"'
expect "/blog/$slug" 'id="user-content-fn-sample"'
expect "/blog/$slug" 'href="#user-content-fnref-sample"'
expect "/blog/$slug" 'id="user-content-fnref-sample"'
headers=$(curl -fsS -D - -o /dev/null "$base/blog-assets/$slug/images/test.png")
grep -qi 'content-type: image/png' <<< "$headers"
grep -qi 'x-content-type-options: nosniff' <<< "$headers"
[[ $(status "/blog-assets/$slug/index.md") == 404 ]]
ln -s "$PWD/components/icons/avatar.png" "$dir/images/outside.png"
[[ $(status "/blog-assets/$slug/images/outside.png") == 404 ]]

write_post 'Content smoke title B' 43
expect /blog 'Content smoke title B'
expect /api/blog-search 'Content smoke title B'
expect "/blog/$slug" '>Content smoke title B</h1>'
expect "/blog/$slug" '>43</span>'

rm "$dir/index.md"
[[ $(status "/blog/$slug") == 404 ]]
[[ $(status "/blog-assets/$slug/images/test.png") == 404 ]]
[[ $(curl -fsS "$base/api/blog-search") != *"$slug"* ]]
[[ $(curl -fsS "$base/blog") != *"$slug"* ]]
echo 'Content smoke check passed.'
