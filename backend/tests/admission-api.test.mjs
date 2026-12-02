import assert from "node:assert/strict"

import { test } from "node:test"

import { createApiApp } from "../server/api.ts"

const apiToken = "test-api-token-that-is-long-enough"

const clinics = [
  { id: 1, nome: "Centro" },

  { id: 2, nome: "Norte" },

  { id: 3, nome: "Sem internações" },
]

function makeAdmission(id, clinicId, name, cpfCns, date, status, options = {}) {
  const patientId = options.patientId ?? id
  return {
    id,

    paciente_id: patientId,

    clinica_id: clinicId,

    data_internacao: new Date(`${date}T00:00:00.000Z`),

    data_alta: status === "Alta" ? new Date(`${date}T00:00:00.000Z`) : null,

    tipo_alta: status === "Alta" ? "Melhorado" : null,

    status,

    paciente: {
      id: patientId,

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

  if (where.prestador && admission.prestador !== where.prestador) return false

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
      findUnique: async ({ where }) => {
        queryCount += 1
        return admissions.find((admission) => admission.id === where.id) ?? null
      },

      count: async ({ where }) => {
        queryCount += 1

        return matchingAdmissions(where).length
      },

      findMany: async ({ where, skip, take }) => {
        queryCount += 1
        const selected = where?.id?.in
          ? admissions.filter((admission) => where.id.in.includes(admission.id))
          : matchingAdmissions(where)

        return selected
          .sort(
            (left, right) =>
              right.data_internacao - left.data_internacao ||
              right.id - left.id,
          )
          .slice(
            skip ?? 0,
            skip !== undefined && take !== undefined ? skip + take : undefined,
          )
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

      delete: async ({ where }) => {
        queryCount += 1
        const index = admissions.findIndex(
          (admission) => admission.id === where.id,
        )
        if (index < 0) {
          throw { code: "P2025" }
        }
        const [deleted] = admissions.splice(index, 1)
        return deleted
      },
    },

    $queryRaw: async (strings, ...values) => {
      const sql = strings.join("?")
      const clinicId = values.find((value) => typeof value === "number")
      const dates = [
        ...new Set(
          values
            .filter((value) => value instanceof Date)
            .map((value) => value.toISOString()),
        ),
      ].map((value) => new Date(value))
      const prestador = values.find((value) => typeof value === "string")
      const selected = matchingAdmissions({
        ...(clinicId ? { clinica_id: clinicId } : {}),
        ...(dates[0] || dates[1]
          ? {
              data_internacao: {
                ...(dates[0] ? { gte: dates[0] } : {}),
                ...(dates[1] ? { lte: dates[1] } : {}),
              },
            }
          : {}),
        ...(prestador ? { prestador } : {}),
      })

      if (sql.includes('AVG(i."data_alta" - i."data_internacao")')) {
        const byClinic = new Map()
        for (const admission of selected) {
          const rows = byClinic.get(admission.clinica_id) ?? []
          rows.push(admission)
          byClinic.set(admission.clinica_id, rows)
        }
        return [...byClinic].map(([clinica_id, rows]) => {
          const discharged = rows.filter((row) => row.data_alta)
          const averageStay = discharged.length
            ? discharged.reduce(
                (sum, row) =>
                  sum + (row.data_alta - row.data_internacao) / 86400000,
                0,
              ) / discharged.length
            : null
          const costs = rows.filter((row) => row.custo_aih != null)
          return {
            clinica_id,
            permanencia_media_dias:
              averageStay === null ? null : Math.round(averageStay * 10) / 10,
            obitos: rows.filter((row) => row.tipo_alta === "Óbito").length,
            total: rows.length,
            custo_aih_medio: costs.length
              ? String(
                  costs.reduce((sum, row) => sum + Number(row.custo_aih), 0) /
                    costs.length,
                )
              : null,
            custos_aih_considerados: costs.length,
          }
        })
      }

      if (sql.includes("WITH qualified AS")) {
        const clinicIdArg = values[0]
        const dateStartArg = values[2]
        const dateEndArg = values[4]
        const providerArg = values[6]
        const searchArg = values[8]
        const withinPeriod = values[11]
        const limitArg = values.at(-2)
        const offsetArg = values.at(-1)
        const filtered = matchingAdmissions({
          ...(clinicIdArg ? { clinica_id: clinicIdArg } : {}),
          ...(providerArg ? { prestador: providerArg } : {}),
          ...(dateStartArg || dateEndArg
            ? {
                data_internacao: {
                  ...(dateStartArg ? { gte: dateStartArg } : {}),
                  ...(dateEndArg ? { lte: dateEndArg } : {}),
                },
              }
            : {}),
          ...(searchArg
            ? {
                paciente: {
                  is: {
                    OR: [
                      {
                        nome: {
                          contains: searchArg,
                          mode: "insensitive",
                        },
                      },
                      {
                        cpf_cns: {
                          contains: searchArg,
                          mode: "insensitive",
                        },
                      },
                    ],
                  },
                },
              }
            : {}),
        })
        const qualifiedPatientIds = new Set(
          filtered.map((admission) => admission.paciente_id),
        )
        const latestByPatient = new Map()
        for (const admission of withinPeriod ? filtered : admissions) {
          if (!qualifiedPatientIds.has(admission.paciente_id)) continue
          const current = latestByPatient.get(admission.paciente_id)
          if (
            !current ||
            admission.data_internacao > current.data_internacao ||
            (admission.data_internacao.getTime() ===
              current.data_internacao.getTime() &&
              admission.id > current.id)
          ) {
            latestByPatient.set(admission.paciente_id, admission)
          }
        }
        const latestAdmissions = [...latestByPatient.values()].sort(
          (left, right) =>
            right.data_internacao - left.data_internacao || right.id - left.id,
        )
        const paged = latestAdmissions.slice(offsetArg, offsetArg + limitArg)
        if (!paged.length) return [{ id: null, total_patients: latestAdmissions.length }]
        return paged.map((admission) => ({
          id: admission.id,
          total_patients: latestAdmissions.length,
        }))
      }

      if (sql.includes("AS total_aih_cost")) {
        const clinicIdArg = values[0]
        const dateStartArg = values[2]
        const dateEndArg = values[4]
        const providerArg = values[6]
        const searchArg = values[8]
        const filtered = matchingAdmissions({
          ...(clinicIdArg ? { clinica_id: clinicIdArg } : {}),
          ...(providerArg ? { prestador: providerArg } : {}),
          ...(dateStartArg || dateEndArg
            ? {
                data_internacao: {
                  ...(dateStartArg ? { gte: dateStartArg } : {}),
                  ...(dateEndArg ? { lte: dateEndArg } : {}),
                },
              }
            : {}),
          ...(searchArg
            ? {
                paciente: {
                  is: {
                    OR: [
                      {
                        nome: {
                          contains: searchArg,
                          mode: "insensitive",
                        },
                      },
                      {
                        cpf_cns: {
                          contains: searchArg,
                          mode: "insensitive",
                        },
                      },
                    ],
                  },
                },
              }
            : {}),
        })
        const costs = filtered.filter(
          (admission) => admission.custo_aih != null,
        )
        return [
          {
            total_aih_cost: costs.length
              ? String(
                  costs.reduce(
                    (sum, admission) => sum + Number(admission.custo_aih),
                    0,
                  ),
                )
              : null,
          },
        ]
      }

      if (sql.includes('SUM(i."custo_aih")')) {
        const byMunicipalityAndClinic = new Map()
        for (const admission of selected) {
          const key = `${admission.paciente.municipio}:${admission.clinica_id}`
          const group = byMunicipalityAndClinic.get(key) ?? {
            municipio: admission.paciente.municipio,
            clinica_id: admission.clinica_id,
            clinica_nome: clinics[admission.clinica_id - 1].nome,
            costs: [],
          }
          if (admission.custo_aih != null) {
            group.costs.push(Number(admission.custo_aih))
          }
          byMunicipalityAndClinic.set(key, group)
        }
        return [...byMunicipalityAndClinic.values()].map((group) => ({
          municipio: group.municipio,
          clinica_id: group.clinica_id,
          clinica_nome: group.clinica_nome,
          custo_aih_total: group.costs.length
            ? String(group.costs.reduce((sum, value) => sum + value, 0))
            : null,
          custos_aih_considerados: group.costs.length,
        }))
      }

      throw new Error("Unexpected summary query.")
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

async function inject(app, url, method = "GET", payload) {
  return app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${apiToken}` },
    ...(payload ? { payload } : {}),
  })
}

function makeRegistrationPrisma({ patients = [], failAdmission = false } = {}) {
  const state = {
    patients: patients.map((patient) => ({ ...patient })),
    admissions: [],
  }
  let transactionCount = 0

  function createAdmission(data) {
    if (failAdmission) throw new Error("simulated admission failure")

    const patient = state.patients.find(({ id }) => id === data.paciente_id)
    if (!patient || !clinics.some(({ id }) => id === data.clinica_id)) {
      throw { code: "P2003" }
    }

    const admission = {
      id: state.admissions.length + 1,
      ...data,
      paciente: {
        id: patient.id,
        nome: patient.nome,
        cpf_cns: patient.cpf_cns,
        municipio: patient.municipio,
        data_nascimento: patient.data_nascimento,
        genero: patient.genero,
      },
      clinica: clinics.find(({ id }) => id === data.clinica_id),
    }
    state.admissions.push(admission)
    return admission
  }

  const transaction = {
    pacientes: {
      create: async ({ data }) => {
        if (state.patients.some(({ cpf_cns }) => cpf_cns === data.cpf_cns)) {
          throw { code: "P2002" }
        }
        const id =
          Math.max(0, ...state.patients.map((patient) => patient.id)) + 1
        const patient = { id, ...data }
        state.patients.push(patient)
        return { id }
      },
    },
    internacoes: { create: async ({ data }) => createAdmission(data) },
  }

  const prisma = {
    pacientes: {
      findUnique: async ({ where }) =>
        state.patients.find(({ cpf_cns }) => cpf_cns === where.cpf_cns) ?? null,
    },
    internacoes: { create: async ({ data }) => createAdmission(data) },
    $transaction: async (callback) => {
      transactionCount += 1
      const previousPatients = state.patients.map((patient) => ({ ...patient }))
      const previousAdmissions = [...state.admissions]
      try {
        return await callback(transaction)
      } catch (error) {
        state.patients.splice(0, state.patients.length, ...previousPatients)
        state.admissions.splice(
          0,
          state.admissions.length,
          ...previousAdmissions,
        )
        throw error
      }
    },
  }

  return {
    prisma,
    state,
    get transactionCount() {
      return transactionCount
    },
  }
}

function registrationPayload(overrides = {}) {
  return {
    paciente: {
      nome: "Camila Silva",
      cpf_cns: "12345678909",
      municipio: "Recife",
      data_nascimento: "1990-04-03",
      genero: "Feminino",
      ...overrides.paciente,
    },
    internacao: {
      clinica_id: 1,
      data_internacao: "2025-02-05",
      status: "Internado",
      solicitante: "Equipe de regulação",
      meio: "Transferência",
      prestador: "Hospital Central",
      carater: "Urgência",
      cid: "A00",
      ...overrides.internacao,
    },
  }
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
      {
        clinica_id: 1,
        clinica_nome: "Centro",
        internado: 1,
        alta: 1,
        permanencia_media_dias: 0,
        custo_aih_medio: null,
        custos_aih_considerados: 0,
      },

      {
        clinica_id: 2,
        clinica_nome: "Norte",
        internado: 0,
        alta: 0,
        permanencia_media_dias: null,
        custo_aih_medio: null,
        custos_aih_considerados: 0,
      },

      {
        clinica_id: 3,

        clinica_nome: "Sem internações",

        internado: 0,

        alta: 0,

        permanencia_media_dias: null,

        custo_aih_medio: null,

        custos_aih_considerados: 0,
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

test("lists each qualifying patient with latest overall admission", async () => {
  const prisma = makePrisma([
    makeAdmission(1, 1, "Alice", "111", "2025-01-02", "Alta", {
      patientId: 10,
    }),
    makeAdmission(2, 2, "Alice", "111", "2025-02-20", "Internado", {
      patientId: 10,
    }),
    makeAdmission(3, 1, "Bruno", "222", "2025-01-03", "Internado", {
      patientId: 20,
    }),
    makeAdmission(4, 1, "Carla", "333", "2025-03-01", "Internado", {
      patientId: 30,
    }),
  ])
  const app = createApiApp(prisma, apiToken)

  try {
    const response = await inject(
      app,
      "/api/admissions/patients?data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31&clinica_id=1&page=1&pageSize=10",
    )
    const body = response.json()

    assert.equal(response.statusCode, 200)
    assert.deepEqual(
      body.data.map((admission) => admission.id),
      [2, 3],
    )
    assert.equal(body.totalPatients, 2)
    assert.equal(body.pagination.total, 2)
  } finally {
    await app.close()
  }
})

test("counts unique patients and sums all matching costs", async () => {
  const admissions = [
    makeAdmission(1, 1, "Alice", "111", "2025-01-02", "Alta", {
      patientId: 10,
    }),
    makeAdmission(2, 1, "Alice", "111", "2025-01-15", "Internado", {
      patientId: 10,
    }),
    makeAdmission(3, 1, "Bruno", "222", "2025-01-03", "Internado", {
      patientId: 20,
    }),
    makeAdmission(4, 2, "Carla", "333", "2025-01-03", "Internado", {
      patientId: 30,
    }),
  ]
  admissions[0].custo_aih = "100.25"
  admissions[1].custo_aih = null
  admissions[2].custo_aih = "50.50"
  admissions[3].custo_aih = "999.99"

  const prisma = makePrisma(admissions)
  const app = createApiApp(prisma, apiToken)

  try {
    const response = await inject(
      app,
      "/api/admissions/patients?data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31&clinica_id=1&page=1&pageSize=10",
    )
    const body = response.json()

    assert.equal(response.statusCode, 200)
    assert.equal(body.totalPatients, 2)
    assert.equal(body.totalAihCost, "150.75")
    assert.equal(body.data.length, 2)
  } finally {
    await app.close()
  }
})

test("paginates unique patient rows and returns explicit empty results", async () => {
  const prisma = makePrisma([
    makeAdmission(1, 1, "Alice", "111", "2025-01-02", "Alta", {
      patientId: 10,
    }),
    makeAdmission(2, 1, "Bruno", "222", "2025-01-03", "Internado", {
      patientId: 20,
    }),
    makeAdmission(3, 1, "Carlos", "333", "2025-01-04", "Internado", {
      patientId: 30,
    }),
  ])
  const app = createApiApp(prisma, apiToken)

  try {
    const secondPage = await inject(
      app,
      "/api/admissions/patients?data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31&page=2&pageSize=1",
    )
    assert.equal(secondPage.statusCode, 200)
    assert.equal(secondPage.json().data.length, 1)
    assert.equal(secondPage.json().pagination.totalPages, 3)

    const empty = await inject(
      app,
      "/api/admissions/patients?search=inexistente&page=1&pageSize=5",
    )
    assert.equal(empty.statusCode, 200)
    assert.deepEqual(empty.json().data, [])
    assert.equal(empty.json().totalPatients, 0)
    assert.equal(empty.json().totalAihCost, null)
    assert.equal(empty.json().pagination.total, 0)

    assert.equal(
      (
        await inject(
          app,
          "/api/admissions/patients?data_internacao_gte=2025-02-30&page=1&pageSize=5",
        )
      ).statusCode,
      400,
    )
    assert.equal(
      (
        await inject(
          app,
          "/api/admissions/patients?data_internacao_gte=2025-03-01&data_internacao_lte=2025-02-01&page=1&pageSize=5",
        )
      ).statusCode,
      400,
    )
  } finally {
    await app.close()
  }
})

test("deletes one admission and preserves its patient", async () => {
  const admissions = [
    makeAdmission(1, 1, "Alice", "111", "2025-01-02", "Alta", {
      patientId: 10,
    }),
    makeAdmission(2, 1, "Alice", "111", "2025-01-20", "Internado", {
      patientId: 10,
    }),
  ]
  const prisma = makePrisma(admissions)
  const app = createApiApp(prisma, apiToken)

  try {
    const deleted = await inject(app, "/api/admissions/1", "DELETE")
    assert.equal(deleted.statusCode, 204)
    assert.equal(admissions.length, 1)
    assert.equal(admissions[0].id, 2)
    assert.equal(admissions[0].paciente.id, 10)

    const remaining = await inject(app, "/api/admissions/2")
    assert.equal(remaining.statusCode, 200)
    assert.equal(remaining.json().paciente.id, 10)
  } finally {
    await app.close()
  }
})

test("returns latest remaining admission after deletion", async () => {
  const admissions = [
    makeAdmission(1, 1, "Alice", "111", "2025-01-02", "Alta", {
      patientId: 10,
    }),
    makeAdmission(2, 1, "Alice", "111", "2025-01-20", "Internado", {
      patientId: 10,
    }),
  ]
  const prisma = makePrisma(admissions)
  const app = createApiApp(prisma, apiToken)

  try {
    assert.equal(
      (await inject(app, "/api/admissions/2", "DELETE")).statusCode,
      204,
    )
    const list = await inject(
      app,
      "/api/admissions/patients?data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31",
    )
    assert.equal(list.statusCode, 200)
    assert.deepEqual(
      list.json().data.map((admission) => admission.id),
      [1],
    )
  } finally {
    await app.close()
  }
})

test("rejects invalid, missing, and unauthenticated admission deletion", async () => {
  const prisma = makePrisma(admissionsFixture())
  const app = createApiApp(prisma, apiToken)

  try {
    assert.equal(
      (await inject(app, "/api/admissions/abc", "DELETE")).statusCode,
      400,
    )
    assert.equal(
      (await inject(app, "/api/admissions/999", "DELETE")).statusCode,
      404,
    )

    const unauthenticated = await app.inject({
      method: "DELETE",
      url: "/api/admissions/1",
    })
    assert.equal(unauthenticated.statusCode, 401)
  } finally {
    await app.close()
  }
})

test("creates a new patient and admission atomically", async () => {
  const fake = makeRegistrationPrisma()
  const app = createApiApp(fake.prisma, apiToken)

  try {
    const response = await inject(
      app,
      "/api/admissions/register",
      "POST",
      registrationPayload(),
    )
    const body = response.json()

    assert.equal(response.statusCode, 201)
    assert.equal(fake.transactionCount, 1)
    assert.equal(fake.state.patients.length, 1)
    assert.equal(fake.state.admissions.length, 1)
    assert.equal(body.paciente_id, fake.state.patients[0].id)
    assert.equal(body.paciente.nome, "Camila Silva")
    assert.equal(body.paciente.cpf_cns, "12345678909")
    assert.equal(body.paciente.municipio, "Recife")
    assert.equal(body.clinica.id, 1)
    assert.equal(body.status, "Internado")
  } finally {
    await app.close()
  }
})

test("returns duplicate patient details without writing records", async () => {
  const existingPatient = {
    id: 8,
    nome: "Nome salvo",
    cpf_cns: "12345678909",
    municipio: "Olinda",
  }
  const fake = makeRegistrationPrisma({ patients: [existingPatient] })
  const app = createApiApp(fake.prisma, apiToken)

  try {
    const response = await inject(
      app,
      "/api/admissions/register",
      "POST",
      registrationPayload(),
    )
    const body = response.json()

    assert.equal(response.statusCode, 409)
    assert.equal(body.error, "PATIENT_EXISTS")
    assert.deepEqual(body.patient, existingPatient)
    assert.equal(fake.transactionCount, 0)
    assert.deepEqual(fake.state.patients, [existingPatient])
    assert.deepEqual(fake.state.admissions, [])
  } finally {
    await app.close()
  }
})

test("creates an admission for a confirmed existing patient", async () => {
  const existingPatient = {
    id: 8,
    nome: "Nome salvo",
    cpf_cns: "555",
    municipio: "Olinda",
  }
  const fake = makeRegistrationPrisma({ patients: [existingPatient] })
  const app = createApiApp(fake.prisma, apiToken)

  try {
    const response = await inject(app, "/api/admissions", "POST", {
      paciente_id: existingPatient.id,
      clinica_id: 1,
      data_internacao: "2025-02-05",
      status: "Internado",
    })
    const body = response.json()

    assert.equal(response.statusCode, 201)
    assert.equal(body.paciente_id, existingPatient.id)
    assert.deepEqual(body.paciente, existingPatient)
    assert.deepEqual(fake.state.patients, [existingPatient])
    assert.equal(fake.state.admissions.length, 1)
    assert.equal(fake.transactionCount, 0)
  } finally {
    await app.close()
  }
})

test("rejects invalid related IDs and rolls back registration", async () => {
  const fake = makeRegistrationPrisma()
  const app = createApiApp(fake.prisma, apiToken)

  try {
    const response = await inject(
      app,
      "/api/admissions/register",
      "POST",
      registrationPayload({ internacao: { clinica_id: 999 } }),
    )
    const body = response.json()

    assert.equal(response.statusCode, 404)
    assert.equal(body.error, "RELATED_RECORD_NOT_FOUND")
    assert.equal(fake.transactionCount, 1)
    assert.deepEqual(fake.state.patients, [])
    assert.deepEqual(fake.state.admissions, [])
  } finally {
    await app.close()
  }
})

test("rolls back a new patient when admission creation fails", async () => {
  const fake = makeRegistrationPrisma({ failAdmission: true })
  const app = createApiApp(fake.prisma, apiToken)

  try {
    const response = await inject(
      app,
      "/api/admissions/register",
      "POST",
      registrationPayload(),
    )
    const body = response.json()

    assert.equal(response.statusCode, 500)
    assert.equal(body.error, "INTERNAL_ERROR")
    assert.equal(fake.transactionCount, 1)
    assert.deepEqual(fake.state.patients, [])
    assert.deepEqual(fake.state.admissions, [])
  } finally {
    await app.close()
  }
})
