import fs from "node:fs";
import assert from "node:assert/strict";
import { measure, extent } from "./website/engine.mjs";
const data = JSON.parse(fs.readFileSync("website/study.json", "utf8"));
let checked = 0;
for (const row of data.records)
  for (const arm of Object.keys(row.arms)) {
    const m = measure(row, arm),
      a = row.arms[arm],
      scale = Math.max(1, ...row.reference.map(Math.abs));
    assert.ok(Math.abs(m.residual - a.residual_inf) < 1e-10 * scale);
    assert.ok(Math.abs(m.bound - a.pressure_error_bound) < 1e-10 * scale);
    assert.equal(m.error, a.pressure_error_inf);
    checked++;
  }
assert.equal(checked, 960);
assert.deepEqual(extent([0, 0]), [-0.5, 0.5]);
console.log(
  `${checked} browser arithmetic projections match saved pressure evidence`,
);
