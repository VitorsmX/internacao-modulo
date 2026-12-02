import assert from "node:assert/strict"

import { test } from "node:test"

import { createApiApp } from "../server/api.ts"

const token = "test-api-token-that-is-long-enough"

function fixture() {
  const patient = {
    id: 1,
    nome: "Pessoa",
    cpf_cns: "98765432100",
    municipio: "Recife",
  }

  const clinic = { id: 1, nome: "Centro" }

  const admissions = [1, 2].map((id) => ({
    id,

    paciente_id: 1,

    clinica_id: 1,

    data_internacao: new Date("2025-01-01T00:00:00.000Z"),

    data_alta: null,

    tipo_alta: null,

    status: "Internado",

    paciente: { ...patient },

    clinica: { ...clinic },
  }))

  const prisma = {
    internacoes: {
      findUnique: async ({ where }) =>
        admissions.find(({ id }) => id === where.id) ?? null,

      update: async ({ where, data }) => {
        const admission = admissions.find(({ id }) => id === where.id)

        Object.assign(admission, data)

        if (data.clinica_id === 2) admission.clinica = { id: 2, nome: "Norte" }

        return admission
      },
    },
  }

  return { app: createApiApp(prisma, token), admissions }
}

function patch(app, id, body, authenticated = true) {
  return app.inject({
    method: "PATCH",

    url: `/api/admissions/${id}`,

    headers: authenticated ? { authorization: `Bearer ${token}` } : {},

    payload: body,
  })
}

test("updates the selected admission and records discharge", async () => {
  const { app, admissions } = fixture()

  try {
    const originalOther = structuredClone(admissions[1])
    const originalPatient = structuredClone(admissions[0].paciente)
    const originalPatientId = admissions[0].paciente_id

    const response = await patch(app, 1, {
      clinica_id: 2,

      data_internacao: "2025-02-01",

      status: "Alta",

      data_alta: "2025-02-05",

      tipo_alta: "Melhora",
    })

    assert.equal(response.statusCode, 200)

    const saved = response.json()

    assert.equal(saved.id, 1)

    assert.equal(saved.clinica_id, 2)

    assert.equal(saved.data_internacao.slice(0, 10), "2025-02-01")

    assert.equal(saved.status, "Alta")

    assert.equal(saved.data_alta.slice(0, 10), "2025-02-05")

    assert.equal(saved.tipo_alta, "Melhora")

    assert.equal(saved.paciente_id, originalPatientId)

    assert.deepEqual(saved.paciente, originalPatient)

    assert.equal(admissions[0].paciente_id, originalPatientId)

    assert.deepEqual(admissions[0].paciente, originalPatient)

    assert.deepEqual(admissions[1], originalOther)

    const corrected = await patch(app, 1, {
      data_alta: "2025-02-06",
      tipo_alta: null,
    })

    assert.equal(corrected.statusCode, 200)

    assert.equal(corrected.json().data_alta.slice(0, 10), "2025-02-06")

    assert.equal(corrected.json().tipo_alta, null)
  } finally {
    await app.close()
  }
})

test("reverses discharge and clears its fields", async () => {
  const { app, admissions } = fixture()

  admissions[0].status = "Alta"

  admissions[0].data_alta = new Date("2025-01-05T00:00:00.000Z")

  admissions[0].tipo_alta = "Melhora"

  try {
    const response = await patch(app, 1, {
      status: "Internado",
      data_alta: null,
      tipo_alta: null,
    })

    assert.equal(response.statusCode, 200)

    assert.equal(admissions[0].status, "Internado")

    assert.equal(admissions[0].data_alta, null)

    assert.equal(admissions[0].tipo_alta, null)
  } finally {
    await app.close()
  }
})

test("rejects inconsistent admission dates", async () => {
  const { app, admissions } = fixture()

  try {
    for (const body of [
      { status: "Alta", data_alta: null },

      { status: "Alta", data_alta: "2024-12-31" },

      { status: "Internado", data_alta: "2025-01-03" },
    ]) {
      const response = await patch(app, 1, body)

      assert.equal(response.statusCode, 400)

      assert.equal(response.json().error, "INVALID_ADMISSION")

      assert.equal(admissions[0].status, "Internado")

      assert.equal(admissions[0].data_alta, null)
    }

    const missing = await patch(app, 99, {
      status: "Alta",
      data_alta: "2025-01-03",
    })

    assert.equal(missing.statusCode, 404)
  } finally {
    await app.close()
  }
})

test("rejects unauthenticated admission updates", async () => {
  const { app, admissions } = fixture()

  try {
    const response = await patch(
      app,
      1,
      { status: "Alta", data_alta: "2025-01-03" },
      false,
    )

    assert.equal(response.statusCode, 401)

    assert.equal(admissions[0].status, "Internado")

    assert.equal(admissions[0].data_alta, null)
  } finally {
    await app.close()
  }
})

test("updates all new admission details through the partial route", async () => {
  const { app, admissions } = fixture()
  admissions[0].solicitante = "Solicitante anterior"
  admissions[0].data_avaliacao = null
  admissions[0].meio = "Meio anterior"
  admissions[0].prestador = "Prestador anterior"
  admissions[0].carater = "Caráter anterior"
  admissions[0].cid = "A00"
  admissions[0].custo_aih = null

  try {
    const response = await patch(app, 1, {
      solicitante: " Unidade de Regulação ",
      data_avaliacao: "2025-01-03",
      meio: "Transferência",
      prestador: "Hospital Central",
      carater: "Urgência",
      cid: "B00",
      custo_aih: "1234.50",
    })

    assert.equal(response.statusCode, 200)
    assert.equal(response.json().solicitante, "Unidade de Regulação")
    assert.equal(response.json().data_avaliacao.slice(0, 10), "2025-01-03")
    assert.equal(response.json().meio, "Transferência")
    assert.equal(response.json().prestador, "Hospital Central")
    assert.equal(response.json().carater, "Urgência")
    assert.equal(response.json().cid, "B00")
    assert.equal(response.json().custo_aih, "1234.50")
    assert.equal(admissions[0].custo_aih, "1234.50")
  } finally {
    await app.close()
  }
})

test("rejects invalid admission details without partially updating", async () => {
  const { app, admissions } = fixture()
  admissions[0].solicitante = "Solicitante anterior"
  admissions[0].data_avaliacao = null
  admissions[0].custo_aih = "5.00"

  try {
    const invalidDate = await patch(app, 1, {
      solicitante: "Não salvar",
      data_avaliacao: "2025-02-30",
    })
    assert.equal(invalidDate.statusCode, 400)
    assert.equal(admissions[0].solicitante, "Solicitante anterior")
    assert.equal(admissions[0].data_avaliacao, null)

    const invalidCost = await patch(app, 1, {
      solicitante: "Não salvar",
      custo_aih: "-1.00",
    })
    assert.equal(invalidCost.statusCode, 400)
    assert.equal(admissions[0].solicitante, "Solicitante anterior")
    assert.equal(admissions[0].custo_aih, "5.00")
  } finally {
    await app.close()
  }
})
