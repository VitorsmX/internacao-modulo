import assert from "node:assert/strict"

import { test } from "node:test"

import {
  ApiError,
  createAdmission,
  getAdmissionSummary,
  getDailyAdmissions,
  getAdmissionsCsv,
  listAdmissions,
  listClinics,
  registerAdmission,
  updateAdmission,
  updatePatient,
} from "../src/lib/api.ts"

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,

    headers: { "Content-Type": "application/json" },
  })
}

async function withMockedFetch(handler, run) {
  const previousFetch = globalThis.fetch

  const calls = []

  globalThis.fetch = async (input, init = {}) => {
    const call = { url: String(input), init }

    calls.push(call)

    return handler(call)
  }

  try {
    await run(calls)
  } finally {
    globalThis.fetch = previousFetch
  }
}

function admission(id, nome) {
  return {
    id,

    paciente_id: id,

    clinica_id: 3,

    data_internacao: `2025-02-0${id}T00:00:00.000Z`,

    data_alta: null,

    tipo_alta: null,

    status: "Internado",

    paciente: {
      id,

      nome,

      cpf_cns: `cpf-${id}`,

      municipio: "Recife",
    },

    clinica: { id: 3, nome: "Clínica Norte" },
  }
}

function page(data, pageNumber, totalPages, total = data.length) {
  return {
    data,

    pagination: {
      page: pageNumber,

      pageSize: 1,

      total,

      totalPages,
    },
  }
}

test("serializes admission filters into a same-origin API request", async () => {
  const expectedAdmission = admission(1, "Ana Lima")

  await withMockedFetch(
    async ({ url, init }) => {
      assert.ok(url.startsWith("/api/admissions?"))

      assert.equal(init.method, "GET")

      assert.equal(init.headers.Authorization, undefined)

      const parsed = new URL(url, "http://localhost")

      assert.equal(parsed.searchParams.get("page"), "2")

      assert.equal(parsed.searchParams.get("pageSize"), "10")

      assert.equal(parsed.searchParams.get("search"), "Ana & Lima")

      assert.equal(parsed.searchParams.get("clinica_id"), "3")

      assert.equal(parsed.searchParams.get("data_internacao_gte"), "2025-02-01")

      assert.equal(parsed.searchParams.get("data_internacao_lte"), "2025-02-28")

      return jsonResponse(page([expectedAdmission], 2, 2, 11))
    },

    async () => {
      const result = await listAdmissions({
        page: 2,

        pageSize: 10,

        search: "Ana & Lima",

        clinica_id: 3,

        data_internacao_gte: "2025-02-01",

        data_internacao_lte: "2025-02-28",
      })

      assert.equal(result.data[0].paciente.nome, "Ana Lima")

      assert.equal(result.pagination.total, 11)
    },
  )
})

test("parses API errors without hiding HTTP status", async () => {
  await withMockedFetch(
    async () =>
      jsonResponse(
        { error: "UNAUTHORIZED", message: "Configure o token da API local." },

        401,
      ),

    async () => {
      await assert.rejects(
        listAdmissions(),

        (error) =>
          error instanceof ApiError &&
          error.status === 401 &&
          error.code === "UNAUTHORIZED" &&
          error.message === "Configure o token da API local.",
      )
    },
  )
})

test("loads all pages for a filtered patient CSV", async () => {
  const first = admission(1, "Ana Lima")

  const second = admission(2, "Ana Silva")

  await withMockedFetch(
    async ({ url }) => {
      const parsed = new URL(url, "http://localhost")

      assert.equal(parsed.pathname, "/api/admissions")

      assert.equal(parsed.searchParams.get("search"), "Ana")

      assert.equal(parsed.searchParams.get("clinica_id"), "3")

      assert.equal(parsed.searchParams.get("data_internacao_gte"), "2025-02-01")

      assert.equal(parsed.searchParams.get("data_internacao_lte"), "2025-02-28")

      const pageNumber = Number(parsed.searchParams.get("page"))

      return pageNumber === 1
        ? jsonResponse(page([first], 1, 2, 2))
        : jsonResponse(page([second], 2, 2, 2))
    },

    async (calls) => {
      const csv = await getAdmissionsCsv({
        page: 8,

        pageSize: 1,

        search: "Ana",

        clinica_id: 3,

        data_internacao_gte: "2025-02-01",

        data_internacao_lte: "2025-02-28",
      })

      assert.equal(calls.length, 2)

      assert.equal(
        calls
          .map(({ url }) =>
            new URL(url, "http://localhost").searchParams.get("page"),
          )
          .join(","),

        "1,2",
      )

      assert.match(csv, /ID;Paciente;CPF\/CNS;Município;Clínica;/)

      assert.match(csv, /Ana Lima/)

      assert.match(csv, /Ana Silva/)

      assert.doesNotMatch(csv, /Custo AIH|Gênero|CID/)
    },
  )
})

test("loads summaries and all clinics, and handles registration responses", async () => {
  const input = {
    paciente: { nome: "Camila", cpf_cns: "555", municipio: "Recife" },

    internacao: {
      clinica_id: 3,

      data_internacao: "2025-02-05",

      status: "Internado",
    },
  }

  const summary = {
    total: 1,

    internado: 1,

    alta: 0,

    data: [
      { clinica_id: 3, clinica_nome: "Clínica Norte", internado: 1, alta: 0 },
    ],
  }

  const patient = { id: 5, nome: "Camila", cpf_cns: "555", municipio: "Recife" }

  const savedAdmission = { ...admission(5, "Camila"), paciente: patient }

  await withMockedFetch(
    async ({ url, init }) => {
      const parsed = new URL(url, "http://localhost")

      if (parsed.pathname === "/api/admissions/summary") {
        assert.equal(parsed.searchParams.get("clinica_id"), "3")

        assert.equal(
          parsed.searchParams.get("data_internacao_gte"),
          "2025-02-01",
        )

        return jsonResponse(summary)
      }

      if (parsed.pathname === "/api/clinics") {
        assert.equal(parsed.searchParams.get("pageSize"), "100")

        return Number(parsed.searchParams.get("page")) === 1
          ? jsonResponse(page([{ id: 3, nome: "Clínica Norte" }], 1, 2, 2))
          : jsonResponse(page([{ id: 4, nome: "Clínica Sul" }], 2, 2, 2))
      }
      if (parsed.pathname === "/api/admissions/register") {
        assert.equal(init.method, "POST")
        const requestBody = JSON.parse(init.body)
        if (requestBody.paciente.cpf_cns === "555") {
          assert.deepEqual(requestBody, input)
          return jsonResponse(savedAdmission)
        }
        assert.deepEqual(requestBody, {
          ...input,
          paciente: { ...input.paciente, cpf_cns: "different" },
        })
        return jsonResponse({ error: "PATIENT_EXISTS", patient }, 409)
      }

      throw new Error(`Unexpected request: ${url}`)
    },

    async (calls) => {
      const result = await getAdmissionSummary({
        clinica_id: 3,

        data_internacao_gte: "2025-02-01",
      })

      const clinics = await listClinics()

      const created = await registerAdmission(input)

      const conflict = await registerAdmission({
        ...input,

        paciente: { ...input.paciente, cpf_cns: "different" },
      })

      assert.deepEqual(result, summary)

      assert.deepEqual(
        clinics.map(({ id }) => id),
        [3, 4],
      )

      assert.equal(created.id, 5)

      assert.deepEqual(conflict, { error: "PATIENT_EXISTS", patient })

      assert.equal(calls.length, 5)
    },
  )
})

test("sends patient updates and confirmed patient IDs through API", async () => {
  const savedAdmission = admission(8, "Nome original")

  const savedPatient = {
    id: 8,

    nome: "Nome atualizado",

    cpf_cns: "888",

    municipio: "Recife",
  }

  await withMockedFetch(
    async ({ url, init }) => {
      if (url === "/api/admissions") {
        assert.equal(init.method, "POST")

        assert.deepEqual(JSON.parse(init.body), {
          paciente_id: 8,

          clinica_id: 3,

          data_internacao: "2025-02-08",

          status: "Internado",
        })

        return jsonResponse(savedAdmission)
      }

      assert.equal(url, "/api/patients/8")

      assert.equal(init.method, "PATCH")

      assert.deepEqual(JSON.parse(init.body), { nome: "Nome atualizado" })

      return jsonResponse(savedPatient)
    },

    async (calls) => {
      const created = await createAdmission({
        paciente_id: 8,

        clinica_id: 3,

        data_internacao: "2025-02-08",

        status: "Internado",
      })

      const updated = await updatePatient(8, { nome: "Nome atualizado" })

      assert.equal(created.paciente_id, 8)

      assert.equal(updated.nome, "Nome atualizado")

      assert.equal(calls.length, 2)
    },
  )
})

test("sends all patient fields in an update", async () => {
  const input = {
    nome: "Nome Novo",
    cpf_cns: "987.654.321-00",
    municipio: "Natal",
  }
  const saved = { id: 8, ...input, cpf_cns: "98765432100" }

  await withMockedFetch(
    async ({ url, init }) => {
      assert.equal(url, "/api/patients/8")
      assert.equal(init.method, "PATCH")
      assert.deepEqual(JSON.parse(init.body), input)
      return jsonResponse(saved)
    },
    async () => {
      assert.deepEqual(await updatePatient(8, input), saved)
    },
  )
})

test("preserves duplicate patient update errors", async () => {
  await withMockedFetch(
    async () =>
      jsonResponse(
        {
          error: "DUPLICATE_CPF_CNS",
          message: "Já existe um paciente com esse CPF/CNS.",
        },
        409,
      ),
    async () => {
      await assert.rejects(
        updatePatient(8, { cpf_cns: "12345678909" }),
        (error) =>
          error instanceof ApiError &&
          error.status === 409 &&
          error.code === "DUPLICATE_CPF_CNS" &&
          error.message === "Já existe um paciente com esse CPF/CNS.",
      )
    },
  )
})

test("sends all admission fields in an update", async () => {
  const input = {
    clinica_id: 4,
    data_internacao: "2025-02-01",
    status: "Alta",
    data_alta: "2025-02-08",
    tipo_alta: "Melhora",
  }
  const saved = { ...admission(8, "Ana"), ...input }
  await withMockedFetch(
    async ({ url, init }) => {
      assert.equal(url, "/api/admissions/8")
      assert.equal(init.method, "PATCH")
      assert.deepEqual(JSON.parse(init.body), input)
      return jsonResponse(saved)
    },
    async () => assert.deepEqual(await updateAdmission(8, input), saved),
  )
})

test("preserves admission update errors", async () => {
  await withMockedFetch(
    async () =>
      jsonResponse(
        { error: "INVALID_ADMISSION", message: "Data inválida." },
        400,
      ),
    async () => {
      await assert.rejects(
        updateAdmission(8, { status: "Alta" }),
        (error) =>
          error instanceof ApiError &&
          error.status === 400 &&
          error.code === "INVALID_ADMISSION" &&
          error.message === "Data inválida.",
      )
    },
  )
})

test("requests daily admission counts", async () => {
  const result = {
    data: [
      {
        clinica_id: 2,
        clinica_nome: "Norte",
        dias: [{ data: "2024-02-29", total: 3 }],
      },
    ],
  }
  await withMockedFetch(
    async ({ url, init }) => {
      const parsed = new URL(url, "http://localhost")
      assert.equal(parsed.pathname, "/api/admissions/daily")
      assert.equal(parsed.searchParams.get("data_internacao_gte"), "2024-02-01")
      assert.equal(parsed.searchParams.get("data_internacao_lte"), "2024-02-29")
      assert.equal(parsed.searchParams.get("clinica_id"), "2")
      assert.equal(init.method, "GET")
      return jsonResponse(result)
    },
    async () => {
      assert.deepEqual(
        await getDailyAdmissions({
          data_internacao_gte: "2024-02-01",
          data_internacao_lte: "2024-02-29",
          clinica_id: 2,
        }),
        result,
      )
    },
  )
})

test("preserves daily admission errors", async () => {
  await withMockedFetch(
    async () =>
      jsonResponse({ error: "UNAUTHORIZED", message: "Acesso negado." }, 401),
    async () =>
      assert.rejects(
        getDailyAdmissions({
          data_internacao_gte: "2024-02-01",
          data_internacao_lte: "2024-02-29",
        }),
        (error) =>
          error instanceof ApiError &&
          error.status === 401 &&
          error.message === "Acesso negado.",
      ),
  )
})
