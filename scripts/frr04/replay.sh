#!/usr/bin/env bash
# Usage: scripts/frr04/replay.sh SHA INDEPENDENT_FRR03.zip SUPPLIER_FRR02.zip OUTPUT_DIR
set -euo pipefail
root="$(git rev-parse --show-toplevel)"
pin="$1"
archive="$2"
supplier="$3"
output="$4"
base=e000aa8c9439a7841ac7d8e465d49e93cf2b8cdd
test "$(git -C "$root" rev-parse HEAD)" = "$pin"
git -C "$root" diff --quiet HEAD
test "$(sha256sum "$archive" | cut -d ' ' -f 1)" = 89b2ecb3ca7797784c9dd315bb7b3f63aca887b9254452543c2bfa6df535b914
test "$(sha256sum "$supplier" | cut -d ' ' -f 1)" = f03be5a94c6bf457f93422c4b4df1f2298c63d6f6c0f335173ce42713f39d112
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
unzip -q "$archive" -d "$tmp"
unzip -q "$supplier" -d "$tmp/supplier"
cmp "$tmp/supplier/schema.sql" "$tmp/data_engineering_schema.sql"
cmp "$tmp/supplier/schema.sql" "$root/docs/evidence/frr-03/data_engineering_schema.sql"
mkdir -p "$output"
export NODE_PATH="$root/node_modules${NODE_PATH:+:$NODE_PATH}"
export PYTHONDONTWRITEBYTECODE=1
for runner in regression-frr03 boundary-frr03 adversarial; do
  sed "s/$base/$pin/" "$tmp/$runner.cjs" > "$tmp/$runner-pinned.cjs"
done
node "$tmp/regression-frr03-pinned.cjs" "$root" "$output/regression.json"
node "$tmp/boundary-frr03-pinned.cjs" "$root" "$output/boundary.json"
python3 "$tmp/producer.py" "$tmp/supplier" > "$output/independent-producer.json"
node "$tmp/adversarial-pinned.cjs" "$root" "$tmp/supplier/schema.sql" "$output/independent-producer.json" > "$output/independent-adversarial.json"
python3 "$root/scripts/frr04/producer-numeric.py" "$tmp/supplier" > "$output/frr04-producer.json"
for test in discrepancies adversarial; do
  args=("$root")
  if [[ "$test" == adversarial ]]; then args+=("$output/frr04-producer.json"); fi
  node --require "$root/scripts/frr03/register-test-ts.cjs" "$root/scripts/frr04/$test.cjs" "${args[@]}" > "$output/frr04-$test.json"
done
node - "$output" "$pin" <<'JS'
const assert=require("node:assert/strict");
const fs=require("node:fs");
const [output,pin]=process.argv.slice(2);
for(const [file,field,count] of [
  ["regression","items",31],["boundary","rows",41],["independent-adversarial","results",19],
  ["frr04-discrepancies","rows",6],["frr04-adversarial","rows",33],
]){
  const evidence=JSON.parse(fs.readFileSync(`${output}/${file}.json`,"utf8"));
  assert.equal(evidence.sha,pin);
  assert.equal(evidence[field].length,count);
  assert.deepEqual(evidence[field].filter(row=>row.status!=="PASS"),[]);
  console.log(`${file}: ${count}/${count} passed on ${pin}`);
}
JS
