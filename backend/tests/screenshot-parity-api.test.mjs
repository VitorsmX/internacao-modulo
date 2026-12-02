import assert from "node:assert/strict"

import { test } from "node:test"

import { createApiApp } from "../server/api.ts"

const token = "test-api-token-that-is-long-enough"

const clinic = { id: 1, nome: "Centro" }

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

      data_avaliacao: "2025-02-04",

      solicitante: "Equipe de regulação",

      meio: "Transferência",

      prestador: "Hospital Central",

      carater: "Urgência",

      cid: "A00",

      custo_aih: "1234.50",

      status: "Internado",

      ...overrides.internacao,
    },
  }
}

function makePrisma({ patients = [] } = {}) {
  const state = {
    patients: patients.map((patient) => ({ ...patient })),
    admissions: [],
  }
  let nextPatientId =
    Math.max(0, ...state.patients.map((patient) => patient.id)) + 1
  const createPatient = (data) => {
    const patient = { id: nextPatientId++, ...data }
    state.patients.push(patient)
    return patient
  }
  const createAdmission = (data) => {
    const patient = state.patients.find(({ id }) => id === data.paciente_id)
    const admission = {
      id: state.admissions.length + 1,
      ...data,
      paciente: { ...patient },
      clinica: { ...clinic },
    }
    state.admissions.push(admission)
    return admission
  }

  const prisma = {
    pacientes: {
      findUnique: async ({ where }) => {
        if (where.cpf_cns !== undefined) {
          return (
            state.patients.find(
              (patient) => patient.cpf_cns === where.cpf_cns,
            ) ?? null
          )
        }
        return state.patients.find((patient) => patient.id === where.id) ?? null
      },
      create: async ({ data }) => createPatient(data),
    },
    internacoes: {
      findUnique: async ({ where }) =>
        state.admissions.find((admission) => admission.id === where.id) ?? null,
      create: async ({ data }) => createAdmission(data),
    },
    $transaction: async (callback) =>
      callback({
        pacientes: {
          create: async ({ data }) => {
            const patient = createPatient(data)
            return { id: patient.id }
          },
        },
        internacoes: {
          create: async ({ data }) => createAdmission(data),
        },
      }),
  }

  return { prisma, state }
}

function inject(app, method, url, payload) {
  return app.inject({
    method,

    url,

    headers: { authorization: `Bearer ${token}` },

    ...(payload ? { payload } : {}),
  })
}

test("creates and reads all patient and admission registration fields", async () => {
  const fake = makePrisma()

  const app = createApiApp(fake.prisma, token)

  try {
    const created = await inject(
      app,

      "POST",

      "/api/admissions/register",

      registrationPayload(),
    )

    assert.equal(created.statusCode, 201)

    const saved = created.json()

    assert.deepEqual(
      {
        nome: saved.paciente.nome,

        cpf_cns: saved.paciente.cpf_cns,

        municipio: saved.paciente.municipio,

        data_nascimento: saved.paciente.data_nascimento.slice(0, 10),

        genero: saved.paciente.genero,
      },

      {
        nome: "Camila Silva",

        cpf_cns: "12345678909",

        municipio: "Recife",

        data_nascimento: "1990-04-03",

        genero: "Feminino",
      },
    )

    assert.deepEqual(
      {
        solicitante: saved.solicitante,

        data_avaliacao: saved.data_avaliacao.slice(0, 10),

        meio: saved.meio,

        prestador: saved.prestador,

        carater: saved.carater,

        cid: saved.cid,

        custo_aih: saved.custo_aih,
      },

      {
        solicitante: "Equipe de regulação",

        data_avaliacao: "2025-02-04",

        meio: "Transferência",

        prestador: "Hospital Central",

        carater: "Urgência",

        cid: "A00",

        custo_aih: "1234.50",
      },
    )

    const patientRead = await inject(app, "GET", "/api/patients/1")

    const admissionRead = await inject(app, "GET", "/api/admissions/1")

    assert.equal(patientRead.statusCode, 200)

    assert.equal(patientRead.json().data_nascimento.slice(0, 10), "1990-04-03")

    assert.equal(patientRead.json().genero, "Feminino")

    assert.equal(admissionRead.statusCode, 200)

    assert.equal(admissionRead.json().custo_aih, "1234.50")

    assert.equal(
      admissionRead.json().paciente.data_nascimento.slice(0, 10),
      "1990-04-03",
    )

    const patientCreated = await inject(app, "POST", "/api/patients", {
      nome: "Pessoa adicional",
      cpf_cns: "98765432100",
      municipio: "Olinda",
      data_nascimento: "2000-09-10",
      genero: "Outro",
    })
    assert.equal(patientCreated.statusCode, 201)
    assert.equal(
      patientCreated.json().data_nascimento.slice(0, 10),
      "2000-09-10",
    )
    assert.equal(patientCreated.json().genero, "Outro")

    const admissionCreated = await inject(app, "POST", "/api/admissions", {
      paciente_id: 1,
      clinica_id: 1,
      data_internacao: "2025-03-01",
      solicitante: "Hospital de origem",
      meio: "Regulação",
      prestador: "Hospital Central",
      carater: "Eletivo",
      cid: "B00",
      custo_aih: "0.25",
      status: "Internado",
    })
    assert.equal(admissionCreated.statusCode, 201)
    assert.equal(admissionCreated.json().solicitante, "Hospital de origem")
    assert.equal(admissionCreated.json().custo_aih, "0.25")
  } finally {
    await app.close()
  }
})

test("requires complete registration while accepting optional evaluation and cost", async () => {
  const fake = makePrisma()

  const app = createApiApp(fake.prisma, token)

  try {
    const requiredCases = [
      registrationPayload({ paciente: { nome: undefined } }),
      registrationPayload({ paciente: { cpf_cns: undefined } }),
      registrationPayload({ paciente: { municipio: undefined } }),
      registrationPayload({ paciente: { data_nascimento: undefined } }),
      registrationPayload({ paciente: { genero: undefined } }),
      registrationPayload({ internacao: { clinica_id: undefined } }),
      registrationPayload({ internacao: { data_internacao: undefined } }),
      registrationPayload({ internacao: { solicitante: undefined } }),
      registrationPayload({ internacao: { meio: undefined } }),
      registrationPayload({ internacao: { prestador: undefined } }),
      registrationPayload({ internacao: { carater: undefined } }),
      registrationPayload({ internacao: { cid: undefined } }),
      registrationPayload({ internacao: { status: undefined } }),
    ]

    for (const payload of requiredCases) {
      const response = await inject(
        app,
        "POST",
        "/api/admissions/register",
        payload,
      )

      assert.equal(response.statusCode, 400)

      assert.equal(response.json().error, "VALIDATION_ERROR")
    }

    const invalidCases = [
      registrationPayload({ paciente: { genero: "Outro valor" } }),

      registrationPayload({ paciente: { data_nascimento: "2025-02-30" } }),
      registrationPayload({
        paciente: { data_nascimento: "2999-01-01" },
      }),
      registrationPayload({
        internacao: { data_avaliacao: "2025-02-30" },
      }),

      registrationPayload({
        internacao: { solicitante: "x".repeat(121) },
      }),
      registrationPayload({ internacao: { meio: "x".repeat(81) } }),
      registrationPayload({ internacao: { prestador: "x".repeat(121) } }),
      registrationPayload({ internacao: { carater: "x".repeat(81) } }),
      registrationPayload({ internacao: { cid: "x".repeat(201) } }),
      registrationPayload({ internacao: { custo_aih: "-1.00" } }),
      registrationPayload({ internacao: { custo_aih: "1.234" } }),
      registrationPayload({ internacao: { custo_aih: "10000000000.00" } }),
      registrationPayload({ internacao: { status: "Alta" } }),
      registrationPayload({
        internacao: { status: "Alta", data_alta: "2025-02-04" },
      }),
    ]

    for (const payload of invalidCases) {
      const response = await inject(
        app,
        "POST",
        "/api/admissions/register",
        payload,
      )

      assert.equal(response.statusCode, 400)
    }

    assert.deepEqual(fake.state.patients, [])

    assert.deepEqual(fake.state.admissions, [])

    const withoutOptionalValues = registrationPayload({
      internacao: { data_avaliacao: undefined, custo_aih: undefined },
    })

    const response = await inject(
      app,

      "POST",

      "/api/admissions/register",

      withoutOptionalValues,
    )

    assert.equal(response.statusCode, 201)
    assert.equal(response.json().data_alta, null)
    assert.equal(response.json().data_avaliacao, null)

    assert.equal(response.json().custo_aih, null)
  } finally {
    await app.close()
  }
})

test("returns duplicate patient values unchanged and reads legacy null demographics", async () => {
  const legacyPatient = {
    id: 1,

    nome: "Nome salvo",

    cpf_cns: "12345678909",

    municipio: "Olinda",

    data_nascimento: null,

    genero: null,
  }

  const fake = makePrisma({ patients: [legacyPatient] })

  const app = createApiApp(fake.prisma, token)

  try {
    const duplicate = await inject(
      app,

      "POST",

      "/api/admissions/register",

      registrationPayload({
        paciente: {
          nome: "Nome alterado",

          municipio: "Recife",

          data_nascimento: "1980-01-01",

          genero: "Masculino",
        },
      }),
    )

    assert.equal(duplicate.statusCode, 409)

    assert.deepEqual(duplicate.json().patient, legacyPatient)

    assert.deepEqual(fake.state.patients, [legacyPatient])

    assert.deepEqual(fake.state.admissions, [])

    const read = await inject(app, "GET", "/api/patients/1")

    assert.equal(read.statusCode, 200)

    assert.equal(read.json().data_nascimento, null)

    assert.equal(read.json().genero, null)
  } finally {
    await app.close()
  }
})
