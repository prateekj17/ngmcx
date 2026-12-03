#!/usr/bin/env bash
# Usage: scripts/frr03/replay-independent.sh SHA INDEPENDENT_FIXTURES.zip OUTPUT_DIR
# Install the pinned test-only PGlite outside this repository and add it to NODE_PATH.
set -euo pipefail
root="$(git rev-parse --show-toplevel)"
pin="$1"
archive="$2"
output="$3"
test "$(git -C "$root" rev-parse HEAD)" = "$pin"
git -C "$root" diff --quiet HEAD
digest="$(sha256sum "$archive" | cut -d ' ' -f 1)"
test "$digest" = 974d70dc6b0c271d6c15815de1f407dcdd1786939595847c79f44a1c2555e079
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
unzip -q "$archive" -d "$scratch"
cmp "$scratch/data_engineering_schema.sql" "$root/docs/evidence/frr-03/data_engineering_schema.sql"
mkdir -p "$output"
export NODE_PATH="$root/node_modules${NODE_PATH:+:$NODE_PATH}"
# Change only the checkout guard in working copies. Inputs and expectations are identical.
for runner in regression boundary; do
  sed "s/042c2072746c07e408a980b169e5140abe61672d/$pin/" "$scratch/$runner.cjs" > "$scratch/$runner-pinned.cjs"
  node "$scratch/$runner-pinned.cjs" "$root" "$output/$runner.json"
done
node - "$output" "$pin" <<'JS'
const assert=require("node:assert/strict");
const fs=require("node:fs");
const [output,pin]=process.argv.slice(2);
for(const [file,field,count] of [["regression","items",31],["boundary","rows",41]]){
  const evidence=JSON.parse(fs.readFileSync(`${output}/${file}.json`,"utf8"));
  assert.equal(evidence.sha,pin);
  assert.equal(evidence[field].length,count);
  assert.deepEqual(evidence[field].filter(row=>row.status!=="PASS"),[]);
  console.log(`${file}: ${count}/${count} passed on ${pin}`);
}
JS
