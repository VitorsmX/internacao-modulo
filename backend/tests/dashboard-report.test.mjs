import assert from "node:assert/strict"

import { test } from "node:test"

import { createApiApp } from "../server/api.ts"

const token = "test-api-token-that-is-long-enough"

const clinics = [
  { id: 1, nome: "Cirúrgica" },

  { id: 2, nome: "Médica" },
]

function makeAdmission(
  id,

  clinica_id,

  municipio,

  prestador,

  data_internacao,

  data_alta,

  tipo_alta,

  status,

  custo_aih,
) {
  return {
    id,

    clinica_id,

    paciente: { municipio },

    prestador,

    data_internacao: new Date(`${data_internacao}T00:00:00.000Z`),

    data_alta: data_alta ? new Date(`${data_alta}T00:00:00.000Z`) : null,

    tipo_alta,

    status,

    custo_aih,
  }
}

const admissions = [
  makeAdmission(
    1,

    1,

    "Recife",

    "Prestador A",

    "2025-01-01",

    "2025-01-11",

    "Óbito",

    "Alta",

    "100.25",
  ),

  makeAdmission(
    2,

    1,

    "Recife",

    "Prestador A",

    "2025-01-02",

    null,

    null,

    "Internado",

    null,
  ),

  makeAdmission(
    3,

    1,

    "Olinda",

    "Prestador A",

    "2025-01-03",

    "2025-01-05",

    "Melhorado",

    "Alta",

    "50.50",
  ),

  makeAdmission(
    4,

    1,

    "Jaboatão",

    "Prestador A",

    "2025-01-04",

    "2025-01-06",

    "Óbito provável",

    "Alta",

    null,
  ),

  makeAdmission(
    5,

    2,

    "Recife",

    "Prestador B",

    "2025-01-04",

    "2025-01-05",

    "Óbito",

    "Alta",

    "500.00",
  ),

  makeAdmission(
    6,

    2,

    "Olinda",

    "Prestador A",

    "2024-12-31",

    "2025-01-02",

    "Melhorado",

    "Alta",

    "100.00",
  ),

  makeAdmission(
    7,

    2,

    "Cabo",

    "Prestador sem custo",

    "2025-01-08",

    null,

    null,

    "Internado",

    null,
  ),
]

function cents(value) {
  return BigInt(Math.round(Number(value) * 100))
}

function formatCents(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`
}

function roundedAverageCents(values) {
  const sum = values.reduce((total, value) => total + cents(value), 0n)

  const count = BigInt(values.length)

  const quotient = sum / count

  const remainder = sum % count

  return quotient + (remainder * 2n >= count ? 1n : 0n)
}

function matchesFilters(admission, { clinicId, start, end, prestador }) {
  return (
    (!clinicId || admission.clinica_id === clinicId) &&
    (!start || admission.data_internacao >= start) &&
    (!end || admission.data_internacao <= end) &&
    (!prestador || admission.prestador === prestador)
  )
}

function fixture() {
  const prisma = {
    clinicas: {
      findMany: async ({ where } = {}) =>
        clinics.filter((clinic) => !where?.id || clinic.id === where.id),
    },

    internacoes: {
      groupBy: async ({ by, where }) => {
        const selected = admissions.filter((admission) =>
          matchesFilters(admission, {
            clinicId: where.clinica_id,

            start: where.data_internacao?.gte,

            end: where.data_internacao?.lte,

            prestador: where.prestador,
          }),
        )

        const groups = new Map()

        for (const admission of selected) {
          const value = by.includes("status")
            ? admission.status
            : admission.data_internacao.toISOString()

          const key = `${admission.clinica_id}:${value}`

          const group = groups.get(key) ?? {
            clinica_id: admission.clinica_id,

            ...(by.includes("status")
              ? { status: admission.status }
              : { data_internacao: admission.data_internacao }),

            _count: { _all: 0 },
          }

          group._count._all++

          groups.set(key, group)
        }

        return [...groups.values()]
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

      assert.match(sql, /i\."data_internacao" >= \?::date/)

      assert.match(sql, /i\."prestador" = \?/)

      const selected = admissions.filter((admission) =>
        matchesFilters(admission, {
          clinicId,

          start: dates[0],

          end: dates[1],

          prestador,
        }),
      )

      if (sql.includes('AVG(i."data_alta" - i."data_internacao")')) {
        assert.match(sql, /i\."tipo_alta" = 'Óbito'/)

        const groups = new Map()

        for (const admission of selected) {
          const group = groups.get(admission.clinica_id) ?? []

          group.push(admission)

          groups.set(admission.clinica_id, group)
        }

        return [...groups].map(([clinica_id, rows]) => {
          const discharged = rows.filter((row) => row.data_alta)

          const stayDays = discharged.map(
            (row) => (row.data_alta - row.data_internacao) / 86400000,
          )

          const costs = rows

            .map((row) => row.custo_aih)

            .filter((value) => value !== null)

          const averageStay = stayDays.length
            ? Math.round(
                (stayDays.reduce((sum, value) => sum + value, 0) /
                  stayDays.length) *
                  10,
              ) / 10
            : null

          return {
            clinica_id,

            permanencia_media_dias: averageStay,

            obitos: rows.filter((row) => row.tipo_alta === "Óbito").length,

            total: rows.length,

            custo_aih_medio: costs.length
              ? formatCents(roundedAverageCents(costs))
              : null,

            custos_aih_considerados: costs.length,
          }
        })
      }

      if (sql.includes('SUM(i."custo_aih")')) {
        const groups = new Map()

        for (const admission of selected) {
          const key = `${admission.paciente.municipio}:${admission.clinica_id}`

          const group = groups.get(key) ?? {
            municipio: admission.paciente.municipio,

            clinica_id: admission.clinica_id,

            clinica_nome: clinics.find(
              (clinic) => clinic.id === admission.clinica_id,
            ).nome,

            costs: [],
          }

          if (admission.custo_aih !== null)
            group.costs.push(admission.custo_aih)

          groups.set(key, group)
        }

        return [...groups.values()].map((group) => ({
          municipio: group.municipio,

          clinica_id: group.clinica_id,

          clinica_nome: group.clinica_nome,

          custo_aih_total: group.costs.length
            ? formatCents(
                group.costs.reduce((sum, value) => sum + cents(value), 0n),
              )
            : null,

          custos_aih_considerados: group.costs.length,
        }))
      }

      throw new Error("Unexpected dashboard query.")
    },
  }

  return createApiApp(prisma, token)
}

function getSummary(app, query = "", authenticated = true) {
  return app.inject({
    method: "GET",

    url: `/api/admissions/summary${query ? `?${query}` : ""}`,

    headers: authenticated ? { authorization: `Bearer ${token}` } : {},
  })
}

test("filters dashboard metrics by admission dates and exact provider", async () => {
  const app = fixture()

  try {
    const response = await getSummary(
      app,

      "data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31&prestador=Prestador%20A",
    )

    assert.equal(response.statusCode, 200)

    assert.equal(response.json().total, 4)

    assert.equal(response.json().internado, 1)

    assert.equal(response.json().alta, 3)

    assert.deepEqual(
      {
        clinica_id: response.json().data[1].clinica_id,

        clinica_nome: response.json().data[1].clinica_nome,

        internado: response.json().data[1].internado,

        alta: response.json().data[1].alta,
      },

      {
        clinica_id: 2,

        clinica_nome: "Médica",

        internado: 0,

        alta: 0,
      },
    )

    assert.equal(response.json().data[1].internado, 0)

    assert.equal(response.json().data[1].alta, 0)
  } finally {
    await app.close()
  }
})

test("averages length of stay using only admissions with discharge dates", async () => {
  const app = fixture()

  try {
    const response = await getSummary(
      app,

      "data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31&prestador=Prestador%20A",
    )

    const body = response.json()

    assert.equal(response.statusCode, 200)

    assert.equal(body.data[0].permanencia_media_dias, 4.7)

    assert.equal(body.data[1].permanencia_media_dias, null)
  } finally {
    await app.close()
  }
})

test("calculates mortality from exact Óbito matches over all matching admissions", async () => {
  const app = fixture()

  try {
    const response = await getSummary(
      app,

      "data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31&prestador=Prestador%20A",
    )

    assert.equal(response.statusCode, 200)

    assert.equal(response.json().total, 4)

    assert.equal(response.json().taxa_obito, 25)
  } finally {
    await app.close()
  }
})

test("averages known AIH costs and reports considered admissions", async () => {
  const app = fixture()

  try {
    const response = await getSummary(
      app,

      "data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31&prestador=Prestador%20A",
    )

    const body = response.json()

    assert.equal(response.statusCode, 200)

    assert.equal(body.data[0].custo_aih_medio, "75.38")

    assert.equal(body.data[0].custos_aih_considerados, 2)

    assert.equal(body.data[1].custo_aih_medio, null)

    assert.equal(body.data[1].custos_aih_considerados, 0)
  } finally {
    await app.close()
  }
})

test("totals known costs by municipality and clinic and preserves no-cost groups", async () => {
  const app = fixture()

  try {
    const response = await getSummary(
      app,

      "data_internacao_gte=2025-01-01&data_internacao_lte=2025-01-31&prestador=Prestador%20A",
    )

    const groups = response.json().custo_por_municipio_clinica

    assert.equal(response.statusCode, 200)

    assert.deepEqual(groups, [
      {
        municipio: "Recife",

        clinica_id: 1,

        clinica_nome: "Cirúrgica",

        custo_aih_total: "100.25",

        custos_aih_considerados: 1,
      },

      {
        municipio: "Olinda",

        clinica_id: 1,

        clinica_nome: "Cirúrgica",

        custo_aih_total: "50.50",

        custos_aih_considerados: 1,
      },

      {
        municipio: "Jaboatão",

        clinica_id: 1,

        clinica_nome: "Cirúrgica",

        custo_aih_total: null,

        custos_aih_considerados: 0,
      },
    ])
  } finally {
    await app.close()
  }
})

test("returns null costs for all-null groups and zero metrics for empty filters", async () => {
  const app = fixture()

  try {
    const noCosts = await getSummary(app, "prestador=Prestador%20sem%20custo")

    assert.equal(noCosts.statusCode, 200)

    assert.equal(noCosts.json().total, 1)

    assert.equal(noCosts.json().taxa_obito, 0)

    assert.equal(noCosts.json().data[1].custo_aih_medio, null)

    assert.equal(noCosts.json().data[1].custos_aih_considerados, 0)

    assert.equal(
      noCosts.json().custo_por_municipio_clinica[0].custo_aih_total,

      null,
    )

    const empty = await getSummary(app, "prestador=Prestador%20inexistente")

    assert.equal(empty.statusCode, 200)

    assert.equal(empty.json().total, 0)

    assert.equal(empty.json().internado, 0)

    assert.equal(empty.json().alta, 0)

    assert.equal(empty.json().taxa_obito, 0)

    assert.deepEqual(empty.json().custo_por_municipio_clinica, [])

    assert.ok(
      empty
        .json()
        .data.every(
          (clinic) =>
            clinic.internado === 0 &&
            clinic.alta === 0 &&
            clinic.custo_aih_medio === null &&
            clinic.custos_aih_considerados === 0,
        ),
    )
  } finally {
    await app.close()
  }
})

test("rejects invalid dashboard date filters and unauthenticated requests", async () => {
  const app = fixture()

  try {
    for (const query of [
      "data_internacao_gte=2025-02-30",

      "data_internacao_gte=2025-02-01&data_internacao_lte=2025-01-31",
    ]) {
      assert.equal((await getSummary(app, query)).statusCode, 400)
    }

    assert.equal((await getSummary(app, "", false)).statusCode, 401)
  } finally {
    await app.close()
  }
})
