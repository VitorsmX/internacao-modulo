import assert from "node:assert/strict"

import { randomUUID } from "node:crypto"

import { test } from "node:test"

import { Pool } from "pg"

import "dotenv/config"

const apiBaseUrl = process.env.API_BASE_URL ?? "http://127.0.0.1:3001"

const apiToken = process.env.API_BEARER_TOKEN

if (!apiToken) {
  throw new Error("API_BEARER_TOKEN deve estar configurado no ambiente local.")
}

async function apiGet(path, token = apiToken, fetcher = fetch) {
  const headers = token === null ? {} : { Authorization: `Bearer ${token}` }

  const response = await fetcher(new URL(path, apiBaseUrl), {
    method: "GET",

    headers,
  })

  return { response, body: await response.json() }
}

function assertPaginatedPage(body, page, pageSize) {
  assert.ok(Array.isArray(body.data), "data deve ser um array")

  assert.ok(
    body.pagination && typeof body.pagination === "object",
    "pagination deve existir",
  )

  assert.equal(body.pagination.page, page, "page deve corresponder à consulta")

  assert.equal(
    body.pagination.pageSize,
    pageSize,
    "pageSize deve corresponder à consulta",
  )

  assert.ok(
    Number.isInteger(body.pagination.total) && body.pagination.total >= 0,

    "total deve ser um inteiro não negativo",
  )

  assert.equal(
    body.pagination.totalPages,

    Math.ceil(body.pagination.total / pageSize),

    "totalPages deve corresponder ao total e pageSize",
  )
}

function firstId(body, resource) {
  assert.ok(Array.isArray(body.data), `${resource} deve retornar um array`)

  assert.ok(
    body.data.length > 0,
    `${resource} precisa ter um registro para testar o detalhe`,
  )

  assert.ok(
    Number.isInteger(body.data[0].id) && body.data[0].id > 0,

    `${resource} deve retornar um ID positivo`,
  )

  return body.data[0].id
}

async function databaseSnapshot(database) {
  const tables = ["Clinicas", "Pacientes", "Internacoes"]
  const entries = await Promise.all(
    tables.map(async (table) => {
      const { rows } = await database.query(
        `SELECT md5(COALESCE(string_agg(to_jsonb(records)::text, '' ORDER BY id), '')) AS digest FROM "${table}" AS records`,
      )
      return [table, rows[0].digest]
    }),
  )

  return Object.fromEntries(entries)
}

const protectedReadPaths = [
  "/api/patients",

  "/api/patients/1",

  "/api/clinics",

  "/api/clinics/1",

  "/api/admissions",

  "/api/admissions/1",
]

test("rejects missing and invalid Bearer for every read route", async () => {
  for (const token of [null, "invalid-test-token"]) {
    for (const path of protectedReadPaths) {
      const { response, body } = await apiGet(path, token)

      assert.equal(
        response.status,
        401,
        "a rota protegida deve rejeitar o Bearer",
      )

      assert.equal(
        body.error,
        "UNAUTHORIZED",
        "a resposta deve identificar a autenticação",
      )
    }
  }
})

test("returns paginated results for all three collections", async () => {
  const collections = [
    "/api/patients?page=1&pageSize=1",

    "/api/clinics?page=1&pageSize=1",

    "/api/admissions?page=1&pageSize=1",
  ]

  for (const path of collections) {
    const { response, body } = await apiGet(path)

    assert.equal(response.status, 200, "a listagem deve responder com HTTP 200")

    assertPaginatedPage(body, 1, 1)

    assert.ok(body.data.length <= 1, "a lista deve respeitar pageSize")
  }
})

test("returns patient and clinic details by listed IDs", async () => {
  for (const [collection, detail] of [
    ["/api/patients?page=1&pageSize=1", "/api/patients/"],

    ["/api/clinics?page=1&pageSize=1", "/api/clinics/"],
  ]) {
    const { response: listResponse, body: listBody } = await apiGet(collection)

    assert.equal(
      listResponse.status,
      200,
      "a listagem deve responder com HTTP 200",
    )

    const id = firstId(listBody, "a coleção")

    const { response, body } = await apiGet(`${detail}${id}`)

    assert.equal(response.status, 200, "o detalhe deve responder com HTTP 200")

    assert.equal(body.id, id, "o detalhe deve corresponder ao ID listado")
  }
})

test("returns admission details with related records", async () => {
  const { response: listResponse, body: listBody } = await apiGet(
    "/api/admissions?page=1&pageSize=1",
  )

  assert.equal(
    listResponse.status,
    200,
    "a listagem deve responder com HTTP 200",
  )

  const id = firstId(listBody, "a coleção de internações")

  const { response, body } = await apiGet(`/api/admissions/${id}`)

  assert.equal(response.status, 200, "o detalhe deve responder com HTTP 200")

  assert.equal(body.id, id, "o detalhe deve corresponder ao ID listado")

  assert.ok(
    body.paciente && Number.isInteger(body.paciente.id),
    "o detalhe deve incluir o paciente",
  )

  assert.ok(
    body.clinica && Number.isInteger(body.clinica.id),
    "o detalhe deve incluir a clínica",
  )
})

test("filters admissions by status", async () => {
  const { response, body } = await apiGet(
    "/api/admissions?page=1&pageSize=10&status=Internado",
  )

  assert.equal(response.status, 200, "o filtro deve responder com HTTP 200")

  assert.ok(Array.isArray(body.data), "data deve ser um array")

  assert.ok(
    body.data.every((admission) => admission.status === "Internado"),

    "todos os resultados devem corresponder ao status solicitado",
  )
})

test("returns empty pagination for a search with no matches", async () => {
  const query = new URLSearchParams({
    page: "1",

    pageSize: "10",

    search: `__tlc_read_test_${randomUUID()}__`,
  })

  const { response, body } = await apiGet(`/api/patients?${query}`)

  assert.equal(response.status, 200, "a busca deve responder com HTTP 200")

  assertPaginatedPage(body, 1, 10)

  assert.equal(
    body.data.length,
    0,
    "a busca sem correspondência deve retornar uma lista vazia",
  )

  assert.equal(
    body.pagination.total,
    0,
    "a busca sem correspondência deve ter total zero",
  )

  assert.equal(
    body.pagination.totalPages,
    0,
    "a busca sem correspondência deve ter zero páginas",
  )
})

test("keeps actual GET routes read-only and diagnostics redacted", async () => {
  const database = new Pool({ connectionString: process.env.DATABASE_URL })

  try {
    const before = await databaseSnapshot(database)

    for (const path of ["/health", ...protectedReadPaths]) {
      const { response } = await apiGet(path)
      assert.ok(
        response.status === 200 || response.status === 404,
        `${path} must complete as a read request without an internal error`,
      )
    }

    const diagnosticMarker = `__tlc_diagnostic_${randomUUID()}__`
    const invalidRequest = await apiGet(
      `/api/patients?page=invalid&search=${encodeURIComponent(diagnosticMarker)}`,
    )
    assert.equal(invalidRequest.response.status, 400)
    assert.deepEqual(invalidRequest.body, {
      error: "VALIDATION_ERROR",
      message: "Os parâmetros ou dados enviados são inválidos.",
    })
    assert.equal(JSON.stringify(invalidRequest.body).includes(diagnosticMarker), false)
    assert.equal(JSON.stringify(invalidRequest.body).includes(apiToken), false)

    assert.deepEqual(
      await databaseSnapshot(database),
      before,
      "GET requests must not create, update, or delete database records",
    )
  } finally {
    await database.end()
  }

  let requestOptions

  const originalFetch = globalThis.fetch

  const originalConsole = {
    log: console.log,

    warn: console.warn,

    error: console.error,
  }

  let logged = false

  globalThis.fetch = async (_url, options) => {
    requestOptions = options

    return new Response('{"status":"ok"}', {
      status: 200,

      headers: { "content-type": "application/json" },
    })
  }

  console.log =
    console.warn =
    console.error =
      () => {
        logged = true
      }

  try {
    const { response, body } = await apiGet("/health", null)

    assert.equal(
      response.status,
      200,
      "a requisição de verificação deve responder com HTTP 200",
    )

    assert.equal(body.status, "ok", "a resposta simulada deve ser lida")

    assert.equal(
      requestOptions.method,
      "GET",
      "o helper deve enviar somente GET",
    )

    assert.equal(
      "body" in requestOptions,
      false,
      "a requisição não deve enviar corpo",
    )
  } finally {
    globalThis.fetch = originalFetch

    console.log = originalConsole.log

    console.warn = originalConsole.warn

    console.error = originalConsole.error
  }

  assert.equal(
    logged,
    false,
    "o helper não deve registrar payloads ou credenciais",
  )
})
