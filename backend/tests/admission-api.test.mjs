import assert from "node:assert/strict"

import { test } from "node:test"

import { createApiApp } from "../server/api.ts"

const apiToken = "test-api-token-that-is-long-enough"

const clinics = [
  { id: 1, nome: "Centro" },

  { id: 2, nome: "Norte" },

  { id: 3, nome: "Sem internações" },
]

function makeAdmission(id, clinicId, name, cpfCns, date, status) {
  return {
    id,

    paciente_id: id,

    clinica_id: clinicId,

    data_internacao: new Date(`${date}T00:00:00.000Z`),

    data_alta: status === "Alta" ? new Date(`${date}T00:00:00.000Z`) : null,

    tipo_alta: status === "Alta" ? "Melhorado" : null,

    status,

    paciente: {
      id,

      nome: name,

      cpf_cns: cpfCns,

      municipio: "Recife",
    },

    clinica: { id: clinicId, nome: clinics[clinicId - 1].nome },
  }
}

function matchesWhere(admission, where) {
  if (where.clinica_id && admission.clinica_id !== where.clinica_id)
    return false

  if (where.paciente_id && admission.paciente_id !== where.paciente_id)
    return false

  if (where.status && admission.status !== where.status) return false

  const dateFilter = where.data_internacao

  if (dateFilter?.gte && admission.data_internacao < dateFilter.gte)
    return false

  if (dateFilter?.lte && admission.data_internacao > dateFilter.lte)
    return false

  const search = where.paciente?.is?.OR

  if (
    search &&
    !search.some((condition) => {
      const [field, filter] = Object.entries(condition)[0]

      return admission.paciente[field]

        .toLocaleLowerCase()

        .includes(filter.contains.toLocaleLowerCase())
    })
  ) {
    return false
  }

  return true
}

function makePrisma(admissions) {
  let queryCount = 0

  const matchingAdmissions = (where) =>
    admissions.filter((admission) => matchesWhere(admission, where))

  return {
    get queryCount() {
      return queryCount
    },

    clinicas: {
      findMany: async () => {
        queryCount += 1

        return clinics
      },
    },

    internacoes: {
      count: async ({ where }) => {
        queryCount += 1

        return matchingAdmissions(where).length
      },

      findMany: async ({ where, skip, take }) => {
        queryCount += 1

        return matchingAdmissions(where)

          .sort(
            (left, right) =>
              right.data_internacao - left.data_internacao ||
              right.id - left.id,
          )

          .slice(skip, skip + take)
      },

      groupBy: async ({ where }) => {
        queryCount += 1

        const counts = new Map()

        for (const admission of matchingAdmissions(where)) {
          const key = `${admission.clinica_id}:${admission.status}`

          counts.set(key, (counts.get(key) ?? 0) + 1)
        }

        return [...counts].map(([key, count]) => {
          const [clinicId, status] = key.split(":")

          return {
            clinica_id: Number(clinicId),

            status,

            _count: { _all: count },
          }
        })
      },
    },
  }
}

function admissionsFixture() {
  return [
    makeAdmission(1, 1, "Ana Lima", "111", "2025-02-02", "Internado"),

    makeAdmission(2, 1, "Ana Moraes", "222", "2025-02-03", "Alta"),

    makeAdmission(3, 1, "Beatriz Souza", "333", "2025-02-04", "Internado"),

    makeAdmission(4, 2, "Ana Costa", "444", "2025-02-04", "Internado"),
  ]
}

async function inject(app, url) {
  return app.inject({
    method: "GET",

    url,

    headers: { authorization: `Bearer ${apiToken}` },
  })
}

test("filters admission list by date, clinic, search, and pagination", async () => {
  const prisma = makePrisma(admissionsFixture())

  const app = createApiApp(prisma, apiToken)

  try {
    const response = await inject(
      app,

      "/api/admissions?data_internacao_gte=2025-02-01&data_internacao_lte=2025-02-03&clinica_id=1&search=ana&page=2&pageSize=1",
    )

    const body = response.json()

    assert.equal(response.statusCode, 200)

    assert.deepEqual(
      body.data.map((admission) => admission.id),
      [1],
    )

    assert.equal(body.pagination.page, 2)

    assert.equal(body.pagination.pageSize, 1)

    assert.equal(body.pagination.total, 2)

    assert.equal(body.pagination.totalPages, 2)
  } finally {
    await app.close()
  }
})

test("aggregates Internado and Alta counts by clinic", async () => {
  const prisma = makePrisma([
    makeAdmission(1, 1, "Ana Lima", "111", "2025-02-02", "Internado"),

    makeAdmission(2, 1, "Ana Moraes", "222", "2025-02-03", "Alta"),

    makeAdmission(3, 1, "Beatriz Souza", "333", "2025-03-04", "Internado"),

    makeAdmission(4, 2, "Ana Costa", "444", "2025-02-04", "Alta"),
  ])

  const app = createApiApp(prisma, apiToken)

  try {
    const response = await inject(
      app,

      "/api/admissions/summary?clinica_id=1&data_internacao_gte=2025-02-01&data_internacao_lte=2025-02-28",
    )

    const body = response.json()

    assert.equal(response.statusCode, 200)

    assert.equal(body.total, 2)

    assert.equal(body.internado, 1)

    assert.equal(body.alta, 1)

    assert.deepEqual(body.data, [
      { clinica_id: 1, clinica_nome: "Centro", internado: 1, alta: 1 },

      { clinica_id: 2, clinica_nome: "Norte", internado: 0, alta: 0 },

      {
        clinica_id: 3,

        clinica_nome: "Sem internações",

        internado: 0,

        alta: 0,
      },
    ])
  } finally {
    await app.close()
  }
})

test("returns empty admission results and zero summary counts", async () => {
  const prisma = makePrisma([])

  const app = createApiApp(prisma, apiToken)

  try {
    const listResponse = await inject(app, "/api/admissions?search=missing")

    const summaryResponse = await inject(app, "/api/admissions/summary")

    const list = listResponse.json()

    const summary = summaryResponse.json()

    assert.equal(listResponse.statusCode, 200)

    assert.deepEqual(list.data, [])

    assert.equal(list.pagination.total, 0)

    assert.equal(list.pagination.totalPages, 0)

    assert.equal(summaryResponse.statusCode, 200)

    assert.equal(summary.total, 0)

    assert.equal(summary.internado, 0)

    assert.equal(summary.alta, 0)

    assert.ok(
      summary.data.every(
        (clinic) => clinic.internado === 0 && clinic.alta === 0,
      ),
    )
  } finally {
    await app.close()
  }
})

test("rejects invalid and reversed dates before querying records", async () => {
  const prisma = makePrisma(admissionsFixture())

  const app = createApiApp(prisma, apiToken)

  try {
    const invalid = await inject(
      app,

      "/api/admissions?data_internacao_gte=2025-02-30",
    )

    const reversed = await inject(
      app,

      "/api/admissions/summary?data_internacao_gte=2025-03-01&data_internacao_lte=2025-02-01",
    )

    assert.equal(invalid.statusCode, 400)

    assert.equal(reversed.statusCode, 400)

    assert.equal(prisma.queryCount, 0)
  } finally {
    await app.close()
  }
})
