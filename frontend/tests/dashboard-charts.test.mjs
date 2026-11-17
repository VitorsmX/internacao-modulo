import assert from "node:assert/strict"
import { test } from "node:test"
import { chartPeriod, fillChartDays } from "../src/lib/dashboard-charts.ts"

test("resolves chart periods", () => {
  assert.deepEqual(chartPeriod("", "", "2024-03-10"), { start: "2024-02-10", end: "2024-03-10" })
  assert.deepEqual(chartPeriod("2024-02-15", "", "2024-03-10"), { start: "2024-02-15", end: "2024-03-15" })
  assert.deepEqual(chartPeriod("", "2024-03-01", "2024-03-10"), { start: "2024-02-01", end: "2024-03-01" })
  assert.deepEqual(chartPeriod("2024-02-29", "2024-03-01", "2024-03-10"), { start: "2024-02-29", end: "2024-03-01" })
})

test("fills missing days with zero", () => {
  assert.deepEqual(fillChartDays("2024-02-28", "2024-03-01", [{ data: "2024-02-29", total: 3 }]), [
    { data: "2024-02-28", total: 0 },
    { data: "2024-02-29", total: 3 },
    { data: "2024-03-01", total: 0 },
  ])
})

test("rejects reversed and overlong periods", () => {
  assert.equal(chartPeriod("2024-03-02", "2024-03-01", "2024-03-10").error, "reversed")
  assert.equal(chartPeriod("2024-01-01", "2025-01-01", "2024-03-10").error, "too-long")
  assert.deepEqual(chartPeriod("2024-01-01", "2024-12-31", "2024-03-10"), { start: "2024-01-01", end: "2024-12-31" })
})

test("handles calendar boundaries without timezone shifts", () => {
  assert.deepEqual(chartPeriod("2024-12-20", "", "2024-03-10"), { start: "2024-12-20", end: "2025-01-18" })
  assert.deepEqual(fillChartDays("2024-12-31", "2025-01-01", []), [{ data: "2024-12-31", total: 0 }, { data: "2025-01-01", total: 0 }])
})
