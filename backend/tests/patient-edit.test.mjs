import assert from "node:assert/strict"

import { test } from "node:test"

import { createApiApp } from "../server/api.ts"

const token = "test-api-token-that-is-long-enough"

function fixture({ failQuery = false } = {}) {
  const patients = [
    { id: 1, nome: "Pessoa A", cpf_cns: "98765432100", municipio: "Recife" },

    { id: 2, nome: "Pessoa B", cpf_cns: "123.456.789-09", municipio: "Olinda" },
  ]

  const prisma = {
    pacientes: {
      findUnique: async ({ where }) =>
        patients.find((p) => p.id === where.id) ?? null,

      update: async ({ where, data }) => {
        const patient = patients.find((p) => p.id === where.id)

        if (!patient) throw { code: "P2025" }

        Object.assign(patient, data)

        return { ...patient, _count: { internacoes: 1 } }
      },
    },

    $queryRaw: async (strings, ...values) => {
      if (failQuery) throw new Error("simulated database failure")

      assert.match(
        strings.join("?"),
        /^\s*SELECT\s+id\s+FROM\s+"Pacientes"\s+WHERE\s+regexp_replace\(cpf_cns,\s*'\[ \.\-\]',\s*'',\s*'g'\)\s*=\s*\?\s+AND\s+id\s*<>\s*\?\s+LIMIT\s+1\s*$/i,
      )

      const [identifier, id] = values

      return patients

        .filter(
          (p) => p.id !== id && p.cpf_cns.replace(/[ .-]/g, "") === identifier,
        )

        .map(({ id: patientId }) => ({ id: patientId }))
    },
  }

  return { app: createApiApp(prisma, token), patients }
}

function patch(app, body, id = 1, authorization = `Bearer ${token}`) {
  return app.inject({
    method: "PATCH",

    url: `/api/patients/${id}`,

    headers: authorization ? { authorization } : {},

    payload: body,
  })
}

test("rejects invalid patient field bounds", async () => {
  const { app, patients } = fixture()

  try {
    for (const body of [
      { nome: " " },

      { nome: "x".repeat(201) },

      { municipio: " " },

      { municipio: "x".repeat(121) },
    ]) {
      const response = await patch(app, body)

      assert.equal(response.statusCode, 400)

      assert.equal(patients[0].nome, "Pessoa A")

      assert.equal(patients[0].municipio, "Recife")
    }
  } finally {
    await app.close()
  }
})

test("saves formatted identifiers as digits", async () => {
  const { app, patients } = fixture()

  try {
    const response = await patch(app, {
      nome: "Nome Novo",

      cpf_cns: "987.654.321-00",

      municipio: "Natal",
    })

    assert.equal(response.statusCode, 200)

    assert.deepEqual(patients[0], {
      id: 1,

      nome: "Nome Novo",

      cpf_cns: "98765432100",

      municipio: "Natal",
    })

    assert.equal(response.json().cpf_cns, "98765432100")
  } finally {
    await app.close()
  }
})

test("rejects formatting-equivalent identifiers owned by another patient", async () => {
  const { app, patients } = fixture()

  try {
    const response = await patch(app, {
      nome: "Não Salvar",

      cpf_cns: "12345678909",

      municipio: "Natal",
    })

    assert.equal(response.statusCode, 409)

    assert.equal(response.json().error, "DUPLICATE_CPF_CNS")

    assert.equal(patients[0].nome, "Pessoa A")

    assert.equal(patients[0].cpf_cns, "98765432100")

    assert.equal(patients[0].municipio, "Recife")
  } finally {
    await app.close()
  }
})

test("rejects unauthenticated patient updates", async () => {
  const { app, patients } = fixture()

  try {
    const response = await patch(app, { nome: "Não Salvar" }, 1, "")

    assert.equal(response.statusCode, 401)

    assert.equal(response.json().error, "UNAUTHORIZED")

    assert.equal(patients[0].nome, "Pessoa A")
  } finally {
    await app.close()
  }
})

test("rejects invalid CPF and CNS during updates", async () => {
  const { app, patients } = fixture()

  try {
    for (const cpf_cns of [
      "12345678900",
      "512345678901230",
      "abc",
      "11111111111",
    ]) {
      const response = await patch(app, { cpf_cns })

      assert.equal(response.statusCode, 400)

      assert.equal(patients[0].cpf_cns, "98765432100")
    }
  } finally {
    await app.close()
  }
})

test("allows a patient to retain their own formatted identifier", async () => {
  const { app, patients } = fixture()

  try {
    const response = await patch(
      app,
      {
        nome: "Nome Atualizado",

        cpf_cns: "12345678909",

        municipio: "Olinda",
      },
      2,
    )

    assert.equal(response.statusCode, 200)

    assert.equal(patients[1].cpf_cns, "12345678909")

    assert.equal(patients[1].nome, "Nome Atualizado")
  } finally {
    await app.close()
  }
})

test("reports a missing patient without changing existing records", async () => {
  const { app, patients } = fixture()

  try {
    const response = await patch(app, { cpf_cns: "12345678909" }, 99)

    assert.equal(response.statusCode, 404)

    assert.equal(response.json().error, "NOT_FOUND")

    assert.equal(patients.length, 2)
  } finally {
    await app.close()
  }
})

test("reports database failures without changing the patient", async () => {
  const { app, patients } = fixture({ failQuery: true })

  try {
    const response = await patch(app, {
      nome: "Não Salvar",

      cpf_cns: "98765432100",

      municipio: "Natal",
    })

    assert.equal(response.statusCode, 500)

    assert.equal(response.json().error, "INTERNAL_ERROR")

    assert.equal(patients[0].nome, "Pessoa A")

    assert.equal(patients[0].municipio, "Recife")
  } finally {
    await app.close()
  }
})

test("requires correction of an invalid stored identifier on partial update", async () => {
  const { app, patients } = fixture()
  patients[0].cpf_cns = "legacy-invalid"
  try {
    const response = await patch(app, { nome: "Não Salvar" })
    assert.equal(response.statusCode, 400)
    assert.equal(response.json().error, "INVALID_CPF_CNS")
    assert.equal(patients[0].nome, "Pessoa A")
    assert.equal(patients[0].cpf_cns, "legacy-invalid")
  } finally {
    await app.close()
  }
})

test("allows a partial update when the stored identifier is valid", async () => {
  const { app, patients } = fixture()
  try {
    const response = await patch(app, { nome: "Nome Atualizado" })
    assert.equal(response.statusCode, 200)
    assert.equal(patients[0].nome, "Nome Atualizado")
    assert.equal(patients[0].cpf_cns, "98765432100")
  } finally {
    await app.close()
  }
})

test("updates birth date and gender without requiring other patient fields", async () => {
  const { app, patients } = fixture()
  patients[0].data_nascimento = new Date("1985-04-03T00:00:00.000Z")
  patients[0].genero = "Feminino"

  try {
    const response = await patch(app, {
      data_nascimento: "1992-11-08",
      genero: "Outro",
    })

    assert.equal(response.statusCode, 200)
    assert.equal(response.json().data_nascimento.slice(0, 10), "1992-11-08")
    assert.equal(response.json().genero, "Outro")
    assert.equal(
      patients[0].data_nascimento.toISOString().slice(0, 10),
      "1992-11-08",
    )
    assert.equal(patients[0].genero, "Outro")
    assert.equal(patients[0].nome, "Pessoa A")
    assert.equal(patients[0].municipio, "Recife")
  } finally {
    await app.close()
  }
})

test("rejects invalid patient demographics without partially updating", async () => {
  const { app, patients } = fixture()
  patients[0].data_nascimento = new Date("1985-04-03T00:00:00.000Z")
  patients[0].genero = "Feminino"
  const original = structuredClone(patients[0])

  try {
    for (const body of [
      { nome: "Não salvar", data_nascimento: "2025-02-30" },
      { nome: "Não salvar", data_nascimento: "2999-01-01" },
      { nome: "Não salvar", genero: "Não listado" },
    ]) {
      const response = await patch(app, body)

      assert.equal(response.statusCode, 400)
      assert.deepEqual(patients[0], original)
    }
  } finally {
    await app.close()
  }
})

test("stores a space-formatted CNS as digits", async () => {
  const { app, patients } = fixture()
  try {
    const response = await patch(app, { cpf_cns: "512 3456 7890 1233" })
    assert.equal(response.statusCode, 200)
    assert.equal(response.json().cpf_cns, "512345678901233")
    assert.equal(patients[0].cpf_cns, "512345678901233")
  } finally {
    await app.close()
  }
})

test("rejects space-formatted CNS duplicates with an explanatory message", async () => {
  const { app, patients } = fixture()
  patients[1].cpf_cns = "512 3456 7890 1233"
  try {
    const response = await patch(app, { cpf_cns: "512345678901233" })
    assert.equal(response.statusCode, 409)
    assert.equal(response.json().error, "DUPLICATE_CPF_CNS")
    assert.equal(
      response.json().message,
      "Já existe um paciente com esse CPF/CNS.",
    )
    assert.equal(patients[0].cpf_cns, "98765432100")
  } finally {
    await app.close()
  }
})
