import assert from "node:assert/strict"

import { test } from "node:test"

import { createApiApp } from "../server/api.ts"

const token = "test-api-token-that-is-long-enough"

const clinics = [
  { id: 1, nome: "Centro" },
  { id: 2, nome: "Norte" },
]

const records = [
  {
    clinica_id: 1,
    data_internacao: new Date("2024-02-28T00:00:00Z"),
    status: "Alta",
    prestador: "Prestador A",
  },

  {
    clinica_id: 1,
    data_internacao: new Date("2024-02-28T00:00:00Z"),
    status: "Internado",
    prestador: "Prestador A",
  },

  {
    clinica_id: 2,
    data_internacao: new Date("2024-02-29T00:00:00Z"),
    status: "Alta",
    prestador: "Prestador B",
  },
  {
    clinica_id: 1,
    data_internacao: new Date("2024-03-01T00:00:00Z"),
    status: "Internado",
    prestador: "Prestador A",
  },

  {
    clinica_id: 1,
    data_internacao: new Date("2024-03-02T00:00:00Z"),
    status: "Alta",
    prestador: "Prestador A",
  },
]

function fixture() {
  const prisma = {
    clinicas: {
      findMany: async ({ where }) =>
        clinics.filter((clinic) => !where?.id || clinic.id === where.id),
    },

    internacoes: {
      groupBy: async ({ by, where }) => {
        assert.deepEqual(by, ["clinica_id", "data_internacao"])

        const groups = new Map()

        for (const record of records) {
          if (where.clinica_id && record.clinica_id !== where.clinica_id)
            continue
          if (where.prestador && record.prestador !== where.prestador) continue

          if (
            record.data_internacao < where.data_internacao.gte ||
            record.data_internacao > where.data_internacao.lte
          )
            continue

          const key = `${record.clinica_id}:${record.data_internacao.toISOString()}`

          const group = groups.get(key) ?? {
            clinica_id: record.clinica_id,
            data_internacao: record.data_internacao,
            _count: { _all: 0 },
          }

          group._count._all++

          groups.set(key, group)
        }

        return [...groups.values()]
      },
    },
  }

  return createApiApp(prisma, token)
}

function get(app, query, authenticated = true) {
  return app.inject({
    method: "GET",
    url: `/api/admissions/daily?${query}`,
    headers: authenticated ? { authorization: `Bearer ${token}` } : {},
  })
}

test("aggregates daily admissions for each clinic", async () => {
  const app = fixture()

  try {
    const res = await get(
      app,
      "data_internacao_gte=2024-02-28&data_internacao_lte=2024-03-01",
    )

    assert.equal(res.statusCode, 200)

    assert.deepEqual(res.json(), {
      data: [
        {
          clinica_id: 1,
          clinica_nome: "Centro",
          dias: [
            { data: "2024-02-28", total: 2 },
            { data: "2024-03-01", total: 1 },
          ],
        },

        {
          clinica_id: 2,
          clinica_nome: "Norte",
          dias: [{ data: "2024-02-29", total: 1 }],
        },
      ],
    })
  } finally {
    await app.close()
  }
})

test("filters clinics and returns empty daily groups", async () => {
  const app = fixture()

  try {
    const res = await get(
      app,
      "data_internacao_gte=2024-02-28&data_internacao_lte=2024-02-28&clinica_id=2",
    )

    assert.equal(res.statusCode, 200)

    assert.deepEqual(res.json(), {
      data: [{ clinica_id: 2, clinica_nome: "Norte", dias: [] }],
    })
  } finally {
    await app.close()
  }
})

test("filters daily admissions by provider", async () => {
  const app = fixture()

  try {
    const res = await get(
      app,
      "data_internacao_gte=2024-02-28&data_internacao_lte=2024-03-01&prestador=Prestador%20A",
    )

    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.json().data, [
      {
        clinica_id: 1,
        clinica_nome: "Centro",
        dias: [
          { data: "2024-02-28", total: 2 },
          { data: "2024-03-01", total: 1 },
        ],
      },
      { clinica_id: 2, clinica_nome: "Norte", dias: [] },
    ])
  } finally {
    await app.close()
  }
})

test("rejects invalid and overlong chart periods", async () => {
  const app = fixture()

  try {
    for (const query of [
      "data_internacao_gte=2024-03-01&data_internacao_lte=2024-02-28",

      "data_internacao_gte=2024-01-01&data_internacao_lte=2025-01-01",

      "data_internacao_gte=2024-02-30&data_internacao_lte=2024-03-01",

      "data_internacao_gte=2024-02-01",
    ])
      assert.equal((await get(app, query)).statusCode, 400)

    assert.equal(
      (
        await get(
          app,
          "data_internacao_gte=2024-01-01&data_internacao_lte=2024-12-31",
        )
      ).statusCode,
      200,
    )
  } finally {
    await app.close()
  }
})

test("rejects unauthenticated chart requests", async () => {
  const app = fixture()

  try {
    const res = await get(
      app,
      "data_internacao_gte=2024-02-28&data_internacao_lte=2024-03-01",
      false,
    )

    assert.equal(res.statusCode, 401)
  } finally {
    await app.close()
  }
})
