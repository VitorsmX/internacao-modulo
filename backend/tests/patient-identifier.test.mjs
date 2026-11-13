import assert from "node:assert/strict"

import { test } from "node:test"

import { normalizePatientIdentifier } from "../server/patient-identifier.ts"

test("validates CPF check digits", () => {
  assert.equal(normalizePatientIdentifier("123.456.789-09"), "12345678909")

  assert.equal(normalizePatientIdentifier("12345678909"), "12345678909")

  assert.equal(normalizePatientIdentifier("12345678900"), null)

  assert.equal(normalizePatientIdentifier("11111111111"), null)
})

test("validates definitive and provisional CNS", () => {
  for (const value of [
    "100000000000007",

    "100000000060018",

    "200000000000003",

    "200000000030018",

    "512345678901233",

    "712345678901236",

    "812345678901232",

    "912345678901239",
  ]) {
    assert.equal(normalizePatientIdentifier(value), value)

    assert.equal(normalizePatientIdentifier(`${value.slice(0, -1)}0`), null)
  }

  assert.equal(normalizePatientIdentifier("312345678901234"), null)
})

test("accepts conventional CPF punctuation and CNS spaces", () => {
  assert.equal(normalizePatientIdentifier(" 123.456.789-09 "), "12345678909")

  assert.equal(
    normalizePatientIdentifier("512 3456 7890 1233"),
    "512345678901233",
  )
})

test("rejects malformed or incomplete identifiers", () => {
  for (const value of [
    "",
    "abc12345678909",
    "123/456/78909",
    "123",
    "123456789090",
    "512.3456.7890.1233",
  ]) {
    assert.equal(normalizePatientIdentifier(value), null)
  }
})
