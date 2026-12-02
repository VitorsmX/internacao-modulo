import { timingSafeEqual } from "node:crypto"

import { PrismaPg } from "@prisma/adapter-pg"

import Fastify, { type FastifyError, type FastifyRequest } from "fastify"

import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import "dotenv/config"

import { PrismaClient } from "../generated/prisma/client"
import { normalizePatientIdentifier } from "./patient-identifier"
import { createLocalAccess, loadLocalUsers, type Actor, type LocalUser } from "./local-auth"
import { csvAmount, maskDocument, serializeCsv, sumCosts } from "./cost-report"

type PatientInput = {
  nome: string

  cpf_cns: string

  municipio: string
}

type PatientRegistrationInput = PatientInput & {
  data_nascimento: string
  genero: PatientGender
}

type PatientPatch = Partial<PatientRegistrationInput>
type PatientPatchData = Partial<PatientInput> & {
  data_nascimento?: Date
  genero?: PatientGender
}

type PatientQuery = {
  page?: number
  pageSize?: number
  search?: string
}

type PatientParams = { id: string }

type ClinicInput = { nome: string }
type ClinicParams = { id: string }
type ClinicQuery = PatientQuery

type AdmissionStatus = "Internado" | "Alta"
type PatientGender = "Feminino" | "Masculino" | "Outro" | "Não informado"
type AdmissionInput = {
  paciente_id: number
  clinica_id: number
  data_internacao: string
  data_alta?: string | null
  tipo_alta?: string | null
  solicitante?: string
  data_avaliacao?: string | null
  meio?: string
  prestador?: string
  carater?: string
  cid?: string
  custo_aih?: string | null
  status: AdmissionStatus
}
type AdmissionRegistrationInput = {
  paciente: PatientRegistrationInput
  internacao: Omit<AdmissionInput, "paciente_id"> & Required<Pick<AdmissionInput, "solicitante" | "meio" | "prestador" | "carater" | "cid">>
}
type AdmissionPatch = Partial<Omit<AdmissionInput, AdmissionDetailText>> & Partial<Record<AdmissionDetailText, string | null>>
type AdmissionQuery = PatientQuery & {
  status?: AdmissionStatus
  paciente_id?: number
  clinica_id?: number
  data_internacao_gte?: string
  data_internacao_lte?: string
  prestador?: string
  custo_pendente?: boolean
  formato?: "csv"
  ultima?: "global" | "recorte"
}
type AdmissionParams = { id: string }

type ApiPrisma = Pick<PrismaClient, "pacientes" | "clinicas" | "internacoes" | "auditoria" | "$transaction" | "$queryRaw">
type ApiStore = Pick<ApiPrisma, "pacientes" | "clinicas" | "internacoes" | "auditoria">
type ApiOptions = { localUsers?: LocalUser[]; origin?: string; audit?: boolean }
interface ClinicStatusCounts {
  internado: number
  alta: number
}

const patientTextFields = {
  nome: { type: "string", minLength: 1, maxLength: 200, pattern: "\\S" },

  cpf_cns: { type: "string", minLength: 1, maxLength: 20, pattern: "\\S" },

  municipio: { type: "string", minLength: 1, maxLength: 120, pattern: "\\S" },
} as const

const patientFields = {
  ...patientTextFields,
  data_nascimento: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  genero: {
    type: "string",
    enum: ["Feminino", "Masculino", "Outro", "Não informado"],
  },
} as const

const idParamSchema = {
  type: "object",
  required: ["id"],
  properties: {
    id: { type: "string", pattern: "^[1-9][0-9]*$", maxLength: 10 },
  },
} as const

const clinicFields = {
  nome: { type: "string", minLength: 1, maxLength: 100, pattern: "\\S" },
} as const

const admissionDetailFields = {
  solicitante: { type: "string", minLength: 1, maxLength: 120, pattern: "\\S" },
  data_avaliacao: {
    anyOf: [
      { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { type: "null" },
    ],
  },
  meio: { type: "string", minLength: 1, maxLength: 80, pattern: "\\S" },
  prestador: { type: "string", minLength: 1, maxLength: 120, pattern: "\\S" },
  carater: { type: "string", minLength: 1, maxLength: 80, pattern: "\\S" },
  cid: { type: "string", minLength: 1, maxLength: 200, pattern: "\\S" },
  custo_aih: {
    anyOf: [
      { type: "string", maxLength: 13, pattern: "^\\d{1,10}(?:\\.\\d{1,2})?$" },
      { type: "null" },
    ],
  },
} as const

const admissionDetailText = ["solicitante", "meio", "prestador", "carater", "cid"] as const
type AdmissionDetailText = (typeof admissionDetailText)[number]

const periodFields = {
  clinica_id: { type: "integer", minimum: 1, maximum: 2147483647 },
  data_internacao_gte: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  data_internacao_lte: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  prestador: { type: "string", maxLength: 120 },
} as const

const admissionFilterFields = {
  ...periodFields,
  status: { type: "string", enum: ["Internado", "Alta"] },
  paciente_id: { type: "integer", minimum: 1, maximum: 2147483647 },
  custo_pendente: { type: "boolean" },
} as const

const admissionFields = {
  paciente_id: { type: "integer", minimum: 1 },
  clinica_id: { type: "integer", minimum: 1 },
  data_internacao: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  data_alta: {
    anyOf: [
      { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { type: "null" },
    ],
  },
  tipo_alta: {
    anyOf: [{ type: "string", maxLength: 100 }, { type: "null" }],
  },
  ...admissionDetailFields,
  status: { type: "string", enum: ["Internado", "Alta"] },
} as const

const admissionPatchFields = {
  ...admissionFields,
  ...Object.fromEntries(admissionDetailText.map((field) => [
    field, { anyOf: [admissionDetailFields[field], { type: "null" }] },
  ])),
}

const admissionRegistrationFields = {
  clinica_id: { type: "integer", minimum: 1 },
  data_internacao: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  data_alta: {
    anyOf: [
      { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { type: "null" },
    ],
  },
  tipo_alta: {
    anyOf: [{ type: "string", maxLength: 100 }, { type: "null" }],
  },
  ...admissionDetailFields,
  status: { type: "string", enum: ["Internado", "Alta"] },
} as const

const patientSelect = {
  id: true,

  nome: true,

  cpf_cns: true,

  municipio: true,

  data_nascimento: true,

  genero: true,

  _count: { select: { internacoes: true } },
} as const

const clinicSelect = {
  id: true,
  nome: true,
  _count: { select: { internacoes: true } },
} as const

const admissionSelect = {
  id: true,
  paciente_id: true,
  clinica_id: true,
  data_internacao: true,
  data_alta: true,
  tipo_alta: true,
  solicitante: true,
  data_avaliacao: true,
  meio: true,
  prestador: true,
  carater: true,
  cid: true,
  custo_aih: true,
  municipio_atendimento: true,
  status: true,
  paciente: {
    select: {
      id: true,
      nome: true,
      cpf_cns: true,
      municipio: true,
      data_nascimento: true,
      genero: true,
    },
  },
  clinica: { select: { id: true, nome: true } },
} as const

class InputError extends Error {}

function isAuthorized(
  authorization: string | undefined,
  tokenBuffer: Buffer,
): boolean {
  if (!authorization?.startsWith("Bearer ")) return false

  const provided = Buffer.from(authorization.slice("Bearer ".length))

  return (
    provided.length === tokenBuffer.length &&
    timingSafeEqual(provided, tokenBuffer)
  )
}

function normalizePatient(input: PatientInput): PatientInput

function normalizePatient(input: PatientPatch): PatientPatchData

function normalizePatient(input: PatientPatch): PatientPatchData {
  const normalized: PatientPatchData = {}

  for (const field of ["nome", "cpf_cns", "municipio"] as const) {
    const value = input[field]

    if (value !== undefined) {
      const trimmed = value.trim()

      if (!trimmed) {
        throw new Error(`${field} não pode ficar vazio.`)
      }

      normalized[field] = trimmed
    }
  }

  if (input.data_nascimento !== undefined) {
    normalized.data_nascimento = parseBirthDate(input.data_nascimento)
  }
  if (input.genero !== undefined) {
    normalized.genero = input.genero
  }

  return normalized
}

function prismaErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error))
    return undefined

  return typeof error.code === "string" ? error.code : undefined
}

function parseIsoDate(
  value: string | null | undefined,
  field: string,
): Date | null {
  if (value == null) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) throw new InputError(`${field} deve estar no formato AAAA-MM-DD.`)

  const [, year, month, day] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    throw new InputError(`${field} contém uma data inválida.`)
  }
  return date
}

function parseBirthDate(value: string): Date {
  const date = parseIsoDate(value, "data_nascimento")!
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  if (date > today) {
    throw new InputError("data_nascimento não pode ser futura.")
  }
  return date
}

function admissionDetails(
  input: Pick<AdmissionInput, "solicitante" | "data_avaliacao" | "meio" | "prestador" | "carater" | "cid" | "custo_aih">,
) {
  return {
    solicitante: input.solicitante?.trim() || null,
    data_avaliacao: parseIsoDate(input.data_avaliacao, "data_avaliacao"),
    meio: input.meio?.trim() || null,
    prestador: input.prestador?.trim() || null,
    carater: input.carater?.trim() || null,
    cid: input.cid?.trim() || null,
    custo_aih: input.custo_aih ?? null,
  }
}

function admissionPatchDetails(input: AdmissionPatch) {
  return {
    ...(input.solicitante !== undefined
      ? { solicitante: input.solicitante?.trim() ?? null }
      : {}),
    ...(input.data_avaliacao !== undefined
      ? { data_avaliacao: parseIsoDate(input.data_avaliacao, "data_avaliacao") }
      : {}),
    ...(input.meio !== undefined ? { meio: input.meio?.trim() ?? null } : {}),
    ...(input.prestador !== undefined
      ? { prestador: input.prestador?.trim() ?? null }
      : {}),
    ...(input.carater !== undefined ? { carater: input.carater?.trim() ?? null } : {}),
    ...(input.cid !== undefined ? { cid: input.cid?.trim() ?? null } : {}),
    ...(input.custo_aih !== undefined ? { custo_aih: input.custo_aih } : {}),
  }
}

function validateAdmissionDates(
  status: AdmissionStatus,
  admissionDate: Date,
  dischargeDate: Date | null,
): string | undefined {
  if (status === "Alta" && !dischargeDate) {
    return "Internações com status Alta precisam de data_alta."
  }
  if (status === "Internado" && dischargeDate) {
    return "Internações com status Internado não podem ter data_alta."
  }
  if (dischargeDate && dischargeDate < admissionDate) {
    return "data_alta não pode ser anterior a data_internacao."
  }
  return undefined
}

function admissionWhere(query: AdmissionQuery) {
  const dateStart = parseIsoDate(
    query.data_internacao_gte,
    "data_internacao_gte",
  )
  const dateEnd = parseIsoDate(query.data_internacao_lte, "data_internacao_lte")
  if (dateStart && dateEnd && dateStart > dateEnd) {
    throw new InputError(
      "data_internacao_gte não pode ser posterior a data_internacao_lte.",
    )
  }

  const search = query.search?.trim()
  return {
    ...(query.status ? { status: query.status } : {}),
    ...(query.paciente_id ? { paciente_id: query.paciente_id } : {}),
    ...(query.clinica_id ? { clinica_id: query.clinica_id } : {}),
    ...(query.prestador?.trim() ? { prestador: query.prestador.trim() } : {}),
    ...(query.custo_pendente ? { custo_aih: null } : {}),
    ...(dateStart || dateEnd
      ? {
          data_internacao: {
            ...(dateStart ? { gte: dateStart } : {}),
            ...(dateEnd ? { lte: dateEnd } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          paciente: {
            is: {
              OR: [
                { nome: { contains: search, mode: "insensitive" as const } },
                {
                  cpf_cns: {
                    contains: search,
                    mode: "insensitive" as const,
                  },
                },
              ],
            },
          },
        }
      : {}),
  }
}

function paginationSchema(properties: Record<string, object>) {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      page: { type: "integer", minimum: 1, maximum: 1000000, default: 1 },
      pageSize: { type: "integer", minimum: 1, maximum: 100, default: 25 },
      search: { type: "string", maxLength: 120 },
      ...properties,
    },
  } as const
}

function maskSessionDocuments(payload: unknown): unknown {
  if (Array.isArray(payload)) return payload.map(maskSessionDocuments)
  if (!payload || Object.getPrototypeOf(payload) !== Object.prototype) return payload
  return Object.fromEntries(Object.entries(payload).map(([key, value]) => [
    key, key === "cpf_cns" && typeof value === "string" ? maskDocument(value) : maskSessionDocuments(value),
  ]))
}

export function createApiApp(prisma: ApiPrisma, apiToken: string, options: ApiOptions = {}) {
  const app = Fastify({ logger: false, bodyLimit: 16 * 1024 })
  const tokenBuffer = Buffer.from(apiToken)
  const serviceActor: Actor = { name: "servico-api", role: "administrador" }
  const access = options.localUsers && createLocalAccess(options.localUsers, options.origin ?? "http://127.0.0.1:8443")
  const actors = new WeakMap<FastifyRequest, Actor>()

  app.addHook("onRequest", async (request, reply) => {
    if (request.routeOptions.url === "/health") return
    reply.header("Cache-Control", "no-store")

    const route = request.routeOptions.url
    const write = !["GET", "HEAD", "OPTIONS"].includes(request.method)
    const trustedService = isAuthorized(request.headers.authorization, tokenBuffer)
    if (access && !trustedService && write && request.headers.origin !== access.origin) {
      return reply.status(403).send({ error: "FORBIDDEN", message: "Origem da solicitação inválida." })
    }
    const actor = trustedService ? serviceActor : access?.current(request.headers.cookie)
    if (actor) actors.set(request, actor)
    if (access && (route === "/api/auth/session" || route === "/api/auth/login" || route === "/api/auth/logout")) return
    if (!actor) {
      return reply

        .header("WWW-Authenticate", "Bearer")

        .status(401)

        .send({
          error: "UNAUTHORIZED",
          message: "Token Bearer inválido ou ausente.",
        })
    }

    const administrativeWrite = request.method === "DELETE" || (write && route?.startsWith("/api/clinics"))
    if ((administrativeWrite && actor.role !== "administrador") ||
        (actor.role === "consulta" && (write || route === "/api/admissions/export"))) {
      return reply.status(403).send({ error: "FORBIDDEN", message: "Seu perfil não tem permissão para esta ação." })
    }
  })

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof InputError) {
      return reply.status(400).send({
        error: "INVALID_ADMISSION",
        message: error.message,
      })
    }

    if (error.validation) {
      return reply.status(400).send({
        error: "VALIDATION_ERROR",
        message: "Os parâmetros ou dados enviados são inválidos.",
        ...(error.validationContext === "body" ? {
          fields: Object.fromEntries(error.validation.map(({ instancePath, keyword, params }) => {
            const path = instancePath.split("/").filter(Boolean)
            if (keyword === "required") path.push(String(params.missingProperty))
            return [path.join("."), keyword === "required" ? "Preencha este campo." : "Confira o valor informado."]
          }).filter(([field]) => field)),
        } : {}),
      })
    }

    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.status(error.statusCode).send({ error: "INVALID_REQUEST", message: "Não foi possível ler a solicitação." })
    }
    console.error("Falha interna na API", { requestId: request.id, code: prismaErrorCode(error) })

    return reply.status(500).send({
      error: "INTERNAL_ERROR",

      message: "Erro interno ao processar a solicitação.",
    })
  })

  app.addHook("preSerialization", (request, _reply, payload, done) => {
    const actor = actors.get(request)
    done(null, actor && actor !== serviceActor ? maskSessionDocuments(payload) : payload)
  })

  async function recordAudit(store: ApiStore, request: FastifyRequest, recordId?: number) {
    if (!options.audit) return
    await store.auditoria.create({
      data: {
        ator: actors.get(request)?.name ?? serviceActor.name,
        acao: request.method === "GET" ? "EXPORTAR" : request.method,
        recurso: request.routeOptions.url ?? request.url.split("?")[0],
        registro_id: recordId,
      },
    })
  }

  function mutate<T>(request: FastifyRequest, write: (store: ApiStore) => Promise<T>, recordId: (result: T) => number) {
    if (!options.audit) return write(prisma)
    return prisma.$transaction(async (transaction) => {
      const result = await write(transaction)
      await recordAudit(transaction, request, recordId(result))
      return result
    })
  }

  app.get("/health", async () => ({ status: "ok" }))

  app.get("/api/auth/session", async (request) => ({
    user: actors.get(request) ?? null,
    requiresLogin: Boolean(access),
  }))

  app.post<{ Body: { name: string; password: string } }>("/api/auth/login", {
    schema: {
      body: {
        type: "object", additionalProperties: false, required: ["name", "password"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 80 },
          password: { type: "string", minLength: 1, maxLength: 256 },
        },
      },
    },
  }, async (request, reply) => {
    if (!access) return reply.status(404).send({ message: "O acesso local não está configurado." })
    const result = await access.login(request.body.name.trim(), request.body.password, request.ip, request.headers.cookie)
    if (result.status !== 200) {
      return reply.status(result.status).send({
        message: result.status === 429 ? "Muitas tentativas. Aguarde alguns minutos." : "Usuário ou senha inválidos.",
      })
    }
    return reply.header("Set-Cookie", result.cookie).send({ user: result.actor, requiresLogin: true })
  })

  app.post("/api/auth/logout", async (request, reply) => {
    if (access) reply.header("Set-Cookie", access.logout(request.headers.cookie))
    return reply.status(204).send()
  })

  app.post<{ Body: { cpf_cns: string } }>("/api/patients/identify", {
    schema: {
      body: { type: "object", required: ["cpf_cns"], additionalProperties: false, properties: { cpf_cns: patientTextFields.cpf_cns } },
    },
  }, async (request, reply) => {
    const document = request.body.cpf_cns.trim()
    const normalized = normalizePatientIdentifier(document)
    const select = { id: true, nome: true, municipio: true } as const
    const known = normalized && await prisma.pacientes.findUnique({ where: { cpf_cns: normalized }, select })
    const patient = known || await prisma.pacientes.findUnique({ where: { cpf_cns: document }, select })
    if (!patient) return reply.status(404).send({ error: "NOT_FOUND", message: "Nenhum paciente encontrado com esse documento." })
    return patient
  })

  app.get("/api/options", async () => {
    const [municipalities, historicalMunicipalities, codes, providers] = await Promise.all([
      prisma.pacientes.findMany({ distinct: ["municipio"], select: { municipio: true } }),
      prisma.internacoes.findMany({
        where: { municipio_atendimento: { not: null } },
        distinct: ["municipio_atendimento"], select: { municipio_atendimento: true },
      }),
      prisma.internacoes.findMany({ where: { cid: { not: null } }, distinct: ["cid"], select: { cid: true } }),
      prisma.internacoes.findMany({
        where: { prestador: { not: null } }, distinct: ["prestador"], select: { prestador: true },
      }),
    ])
    const sorted = (values: (string | null)[]) => [...new Set(values.filter((value): value is string => Boolean(value)))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
    return {
      municipios: sorted([...municipalities.map(({ municipio }) => municipio), ...historicalMunicipalities.map(({ municipio_atendimento }) => municipio_atendimento)]),
      cids: sorted(codes.map(({ cid }) => cid)),
      prestadores: sorted(providers.map(({ prestador }) => prestador)),
    }
  })

  app.get<{ Querystring: PatientQuery }>(
    "/api/patients",

    {
      schema: {
        querystring: {
          type: "object",

          additionalProperties: false,

          properties: {
            page: { type: "integer", minimum: 1, maximum: 1000000, default: 1 },

            pageSize: {
              type: "integer",
              minimum: 1,
              maximum: 100,
              default: 25,
            },

            search: { type: "string", maxLength: 120 },
          },
        },
      },
    },

    async (request) => {
      const page = request.query.page ?? 1

      const pageSize = request.query.pageSize ?? 25

      const search = request.query.search?.trim()

      const where = search
        ? {
            OR: [
              { nome: { contains: search, mode: "insensitive" as const } },

              { cpf_cns: { contains: search, mode: "insensitive" as const } },

              { municipio: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : undefined

      const [total, data] = await Promise.all([
        prisma.pacientes.count({ where }),

        prisma.pacientes.findMany({
          where,

          select: patientSelect,

          orderBy: { nome: "asc" },

          skip: (page - 1) * pageSize,

          take: pageSize,
        }),
      ])

      return {
        data,

        pagination: {
          page,

          pageSize,

          total,

          totalPages: Math.ceil(total / pageSize),
        },
      }
    },
  )

  app.get<{ Params: PatientParams }>(
    "/api/patients/:id",

    {
      schema: {
        params: {
          type: "object",

          required: ["id"],

          properties: {
            id: { type: "string", pattern: "^[1-9][0-9]*$", maxLength: 10 },
          },
        },
      },
    },

    async (request, reply) => {
      const id = Number(request.params.id)

      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      const patient = await prisma.pacientes.findUnique({
        where: { id },

        select: patientSelect,
      })

      if (!patient) {
        return reply
          .status(404)
          .send({ error: "NOT_FOUND", message: "Paciente não encontrado." })
      }

      return patient
    },
  )

  app.post<{ Body: PatientRegistrationInput }>(
    "/api/patients",

    {
      schema: {
        body: {
          type: "object",

          additionalProperties: false,

          required: [
            "nome",
            "cpf_cns",
            "municipio",
            "data_nascimento",
            "genero",
          ],

          properties: patientFields,
        },
      },
    },

    async (request, reply) => {
      try {
        const patient = await mutate(request, (store) => store.pacientes.create({
          data: {
            ...normalizePatient(request.body),
            data_nascimento: parseBirthDate(request.body.data_nascimento),
            genero: request.body.genero,
          },

          select: patientSelect,
        }), (created) => created.id)

        return reply.status(201).send(patient)
      } catch (error) {
        if (prismaErrorCode(error) === "P2002") {
          return reply.status(409).send({
            error: "DUPLICATE_CPF_CNS",

            message: "Já existe um paciente com esse CPF/CNS.",
          })
        }

        throw error
      }
    },
  )

  app.patch<{
    Params: PatientParams
    Body: PatientPatch
  }>(
    "/api/patients/:id",

    {
      schema: {
        params: {
          type: "object",

          required: ["id"],

          properties: {
            id: { type: "string", pattern: "^[1-9][0-9]*$", maxLength: 10 },
          },
        },

        body: {
          type: "object",

          additionalProperties: false,

          minProperties: 1,

          properties: patientFields,
        },
      },
    },

    async (request, reply) => {
      const id = Number(request.params.id)

      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      try {
        const data = normalizePatient(request.body)
        const existingPatient = await prisma.pacientes.findUnique({
          where: { id },
          select: { cpf_cns: true },
        })
        if (!existingPatient) {
          return reply
            .status(404)
            .send({ error: "NOT_FOUND", message: "Paciente não encontrado." })
        }
        const cpfCns = normalizePatientIdentifier(
          data.cpf_cns ?? existingPatient.cpf_cns,
        )
        if (!cpfCns) {
          return reply.status(400).send({
            error: "INVALID_CPF_CNS",
            message: "Informe um CPF ou CNS válido.",
          })
        }

        if (data.cpf_cns !== undefined) {
          const duplicates = await prisma.$queryRaw<{ id: number }[]>`
            SELECT id FROM "Pacientes"
            WHERE regexp_replace(cpf_cns, '[ .-]', '', 'g') = ${cpfCns}
              AND id <> ${id}
            LIMIT 1
          `
          if (duplicates.length > 0) {
            return reply.status(409).send({
              error: "DUPLICATE_CPF_CNS",
              message: "Já existe um paciente com esse CPF/CNS.",
            })
          }
          data.cpf_cns = cpfCns
        }

        return await mutate(request, (store) => store.pacientes.update({
          where: { id },

          data,

          select: patientSelect,
        }), () => id)
      } catch (error) {
        if (prismaErrorCode(error) === "P2025") {
          return reply
            .status(404)
            .send({ error: "NOT_FOUND", message: "Paciente não encontrado." })
        }

        if (prismaErrorCode(error) === "P2002") {
          return reply.status(409).send({
            error: "DUPLICATE_CPF_CNS",

            message: "Já existe um paciente com esse CPF/CNS.",
          })
        }

        throw error
      }
    },
  )

  app.delete<{ Params: PatientParams }>(
    "/api/patients/:id",

    {
      schema: {
        params: {
          type: "object",

          required: ["id"],

          properties: {
            id: { type: "string", pattern: "^[1-9][0-9]*$", maxLength: 10 },
          },
        },
      },
    },

    async (request, reply) => {
      const id = Number(request.params.id)

      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      try {
        const patient = await prisma.pacientes.findUnique({
          where: { id },

          select: { id: true, _count: { select: { internacoes: true } } },
        })

        if (!patient) {
          return reply
            .status(404)
            .send({ error: "NOT_FOUND", message: "Paciente não encontrado." })
        }

        if (patient._count.internacoes > 0) {
          return reply.status(409).send({
            error: "PATIENT_HAS_ADMISSIONS",

            message:
              "Não é possível excluir um paciente com internações registradas.",
          })
        }

        await mutate(request, (store) => store.pacientes.delete({ where: { id } }), () => id)

        return reply.status(204).send()
      } catch (error) {
        if (prismaErrorCode(error) === "P2003") {
          return reply.status(409).send({
            error: "PATIENT_HAS_ADMISSIONS",

            message:
              "Não é possível excluir um paciente com internações registradas.",
          })
        }

        throw error
      }
    },
  )

  app.get<{ Querystring: ClinicQuery }>(
    "/api/clinics",
    {
      schema: {
        querystring: paginationSchema({}),
      },
    },
    async (request) => {
      const page = request.query.page ?? 1
      const pageSize = request.query.pageSize ?? 25
      const search = request.query.search?.trim()
      const where = search
        ? { nome: { contains: search, mode: "insensitive" as const } }
        : undefined
      const [total, data] = await Promise.all([
        prisma.clinicas.count({ where }),
        prisma.clinicas.findMany({
          where,
          select: clinicSelect,
          orderBy: { nome: "asc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ])

      return {
        data,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      }
    },
  )

  app.get<{ Params: ClinicParams }>(
    "/api/clinics/:id",
    { schema: { params: idParamSchema } },
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      const clinic = await prisma.clinicas.findUnique({
        where: { id },
        select: clinicSelect,
      })
      if (!clinic) {
        return reply
          .status(404)
          .send({ error: "NOT_FOUND", message: "Clínica não encontrada." })
      }
      return clinic
    },
  )

  app.post<{ Body: ClinicInput }>(
    "/api/clinics",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["nome"],
          properties: clinicFields,
        },
      },
    },
    async (request, reply) => {
      try {
        const clinic = await mutate(request, (store) => store.clinicas.create({
          data: { nome: request.body.nome.trim() },
          select: clinicSelect,
        }), (created) => created.id)
        return reply.status(201).send(clinic)
      } catch (error) {
        if (prismaErrorCode(error) === "P2002") {
          return reply.status(409).send({
            error: "DUPLICATE_CLINIC",
            message: "Já existe uma clínica com esse nome.",
          })
        }
        throw error
      }
    },
  )

  app.patch<{
    Params: ClinicParams
    Body: ClinicInput
  }>(
    "/api/clinics/:id",
    {
      schema: {
        params: idParamSchema,
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          required: ["nome"],
          properties: clinicFields,
        },
      },
    },
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      try {
        return await mutate(request, (store) => store.clinicas.update({
          where: { id },
          data: { nome: request.body.nome.trim() },
          select: clinicSelect,
        }), () => id)
      } catch (error) {
        if (prismaErrorCode(error) === "P2025") {
          return reply
            .status(404)
            .send({ error: "NOT_FOUND", message: "Clínica não encontrada." })
        }
        if (prismaErrorCode(error) === "P2002") {
          return reply.status(409).send({
            error: "DUPLICATE_CLINIC",
            message: "Já existe uma clínica com esse nome.",
          })
        }
        throw error
      }
    },
  )

  app.delete<{ Params: ClinicParams }>(
    "/api/clinics/:id",
    { schema: { params: idParamSchema } },
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      try {
        const clinic = await prisma.clinicas.findUnique({
          where: { id },
          select: { id: true, _count: { select: { internacoes: true } } },
        })
        if (!clinic) {
          return reply
            .status(404)
            .send({ error: "NOT_FOUND", message: "Clínica não encontrada." })
        }
        if (clinic._count.internacoes > 0) {
          return reply.status(409).send({
            error: "CLINIC_HAS_ADMISSIONS",
            message:
              "Não é possível excluir uma clínica com internações registradas.",
          })
        }
        await mutate(request, (store) => store.clinicas.delete({ where: { id } }), () => id)
        return reply.status(204).send()
      } catch (error) {
        if (prismaErrorCode(error) === "P2003") {
          return reply.status(409).send({
            error: "CLINIC_HAS_ADMISSIONS",
            message:
              "Não é possível excluir uma clínica com internações registradas.",
          })
        }
        throw error
      }
    },
  )

  app.get<{ Querystring: AdmissionQuery }>(
    "/api/admissions/daily",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          required: ["data_internacao_gte", "data_internacao_lte"],
          properties: {
            clinica_id: { type: "integer", minimum: 1 },
            data_internacao_gte: {
              type: "string",
              pattern: "^\\d{4}-\\d{2}-\\d{2}$",
            },
            data_internacao_lte: {
              type: "string",
              pattern: "^\\d{4}-\\d{2}-\\d{2}$",
            },
            prestador: { type: "string", maxLength: 120 },
          },
        },
      },
    },
    async (request) => {
      const start = parseIsoDate(
        request.query.data_internacao_gte,
        "data_internacao_gte",
      )!
      const end = parseIsoDate(
        request.query.data_internacao_lte,
        "data_internacao_lte",
      )!
      const days = (end.getTime() - start.getTime()) / 86400000 + 1
      if (days < 1 || days > 366) {
        throw new InputError("Selecione um período válido de até 366 dias.")
      }
      const [clinics, groups] = await Promise.all([
        prisma.clinicas.findMany({
          where: request.query.clinica_id
            ? { id: request.query.clinica_id }
            : {},
          select: { id: true, nome: true },
          orderBy: { id: "asc" },
        }),
        prisma.internacoes.groupBy({
          by: ["clinica_id", "data_internacao"],
          where: admissionWhere(request.query),
          _count: { _all: true },
          orderBy: [{ clinica_id: "asc" }, { data_internacao: "asc" }],
        }),
      ])
      return {
        data: clinics.map((clinic) => ({
          clinica_id: clinic.id,
          clinica_nome: clinic.nome,
          dias: groups
            .filter((group) => group.clinica_id === clinic.id)
            .map((group) => ({
              data: group.data_internacao.toISOString().slice(0, 10),
              total: group._count._all,
            })),
        })),
      }
    },
  )

  app.get<{ Querystring: AdmissionQuery }>(
    "/api/admissions",
    {
      schema: {
        querystring: paginationSchema(admissionFilterFields),
      },
    },
    async (request) => {
      const { page = 1, pageSize = 25 } = request.query
      const where = admissionWhere(request.query)
      const [total, data] = await Promise.all([
        prisma.internacoes.count({ where }),
        prisma.internacoes.findMany({
          where,
          select: admissionSelect,
          orderBy: [{ data_internacao: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ])
      return {
        data,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      }
    },
  )

  app.get<{ Querystring: AdmissionQuery }>("/api/admissions/export", {
    schema: { querystring: paginationSchema(admissionFilterFields) },
  }, async (request, reply) => {
    const limit = 50_000
    const records = await prisma.internacoes.findMany({
      where: admissionWhere(request.query), select: admissionSelect,
      orderBy: [{ data_internacao: "desc" }, { id: "desc" }], take: limit + 1,
    })
    if (records.length > limit) {
      return reply.status(422).send({ message: "Reduza o período ou escolha uma clínica para gerar o CSV." })
    }
    const rows = records.map((record) => [
      record.id, record.paciente.nome, maskDocument(record.paciente.cpf_cns),
      record.municipio_atendimento ?? record.paciente.municipio, record.clinica.nome,
      record.data_internacao.toISOString().slice(0, 10), record.data_alta?.toISOString().slice(0, 10),
      record.tipo_alta, record.status, record.prestador,
      csvAmount(record.custo_aih?.toFixed(2) ?? null), record.custo_aih == null ? "Pendente" : "Informado",
    ])
    await recordAudit(prisma, request)
    return reply.type("text/csv; charset=utf-8").header("Content-Disposition", 'attachment; filename="internacoes.csv"').send(serializeCsv([
      ["ID", "Paciente", "CPF/CNS (final)", "Município da internação", "Clínica", "Data de internação", "Data de alta", "Tipo de alta", "Status", "Prestador", "Custo AIH (R$)", "Situação do custo"],
      ...rows,
    ]))
  })

  app.get<{ Querystring: AdmissionQuery }>(
    "/api/admissions/patients",
    {
      schema: {
        querystring: paginationSchema({
          ...periodFields,
          ultima: { type: "string", enum: ["global", "recorte"] },
        }),
      },
    },
    async (request) => {
      const { page = 1, pageSize = 25 } = request.query
      const where = admissionWhere(request.query)
      const clinicId = request.query.clinica_id ?? null
      const dateStart = where.data_internacao?.gte ?? null
      const dateEnd = where.data_internacao?.lte ?? null
      const search = request.query.search?.trim() || null
      const provider = where.prestador ?? null
      const withinPeriod = request.query.ultima === "recorte"
      const offset = (page - 1) * pageSize

      const [pagedLatestAdmissions, totalCostRows] = await Promise.all([
        prisma.$queryRaw<{
          id: number | null
          total_patients: number
        }[]>`
          WITH qualified AS (
            SELECT DISTINCT i."paciente_id"
            FROM "Internacoes" i
            JOIN "Pacientes" p ON p."id" = i."paciente_id"
            WHERE (${clinicId}::int IS NULL OR i."clinica_id" = ${clinicId})
              AND (${dateStart}::date IS NULL OR i."data_internacao" >= ${dateStart}::date)
              AND (${dateEnd}::date IS NULL OR i."data_internacao" <= ${dateEnd}::date)
              AND (${provider}::text IS NULL OR i."prestador" = ${provider})
              AND (
                ${search}::text IS NULL
                OR p."nome" ILIKE '%' || ${search} || '%'
                OR p."cpf_cns" ILIKE '%' || ${search} || '%'
              )
          ),
          latest AS (
            SELECT
              i."id",
              i."paciente_id",
              i."data_internacao",
              ROW_NUMBER() OVER (
                PARTITION BY i."paciente_id"
                ORDER BY i."data_internacao" DESC, i."id" DESC
              ) AS rn
            FROM "Internacoes" i
            JOIN qualified q ON q."paciente_id" = i."paciente_id"
            WHERE NOT ${withinPeriod}::boolean OR (
              (${clinicId}::int IS NULL OR i."clinica_id" = ${clinicId})
              AND (${dateStart}::date IS NULL OR i."data_internacao" >= ${dateStart}::date)
              AND (${dateEnd}::date IS NULL OR i."data_internacao" <= ${dateEnd}::date)
              AND (${provider}::text IS NULL OR i."prestador" = ${provider})
            )
          )
          SELECT page."id", population.total_patients
          FROM (SELECT COUNT(*)::int AS total_patients FROM qualified) population
          LEFT JOIN LATERAL (
            SELECT l."id", l."data_internacao"
            FROM latest l
            WHERE l.rn = 1
            ORDER BY l."data_internacao" DESC, l."id" DESC
            LIMIT ${pageSize}
            OFFSET ${offset}
          ) page ON TRUE
          ORDER BY page."data_internacao" DESC, page."id" DESC
        `,
        prisma.$queryRaw<{
          total_aih_cost: string | null
        }[]>`
          SELECT ROUND(SUM(i."custo_aih"), 2)::text AS total_aih_cost
          FROM "Internacoes" i
          JOIN "Pacientes" p ON p."id" = i."paciente_id"
          WHERE (${clinicId}::int IS NULL OR i."clinica_id" = ${clinicId})
            AND (${dateStart}::date IS NULL OR i."data_internacao" >= ${dateStart}::date)
            AND (${dateEnd}::date IS NULL OR i."data_internacao" <= ${dateEnd}::date)
            AND (${provider}::text IS NULL OR i."prestador" = ${provider})
            AND (
              ${search}::text IS NULL
              OR p."nome" ILIKE '%' || ${search} || '%'
              OR p."cpf_cns" ILIKE '%' || ${search} || '%'
            )
        `,
      ])

      const latestIds = pagedLatestAdmissions.flatMap((row) => row.id === null ? [] : [row.id])
      const totalPatients = pagedLatestAdmissions[0]?.total_patients ?? 0
      const latestAdmissions = latestIds.length
        ? await prisma.internacoes.findMany({
            where: { id: { in: latestIds } },
            select: admissionSelect,
          })
        : []
      const admissionsById = new Map(
        latestAdmissions.map((admission) => [admission.id, admission]),
      )

      return {
        data: latestIds
          .map((id) => admissionsById.get(id))
          .filter((admission): admission is NonNullable<typeof admission> =>
            Boolean(admission),
          ),
        totalPatients,
        totalAihCost: totalCostRows[0]?.total_aih_cost ?? null,
        pagination: {
          page,
          pageSize,
          total: totalPatients,
          totalPages: Math.ceil(totalPatients / pageSize),
        },
      }
    },
  )

  app.get<{ Querystring: AdmissionQuery }>(
    "/api/admissions/summary",
    {
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: { ...periodFields, formato: { type: "string", enum: ["csv"] } },
        },
      },
    },
    async (request, reply) => {
      const where = admissionWhere(request.query)
      const clinicId = request.query.clinica_id ?? null
      const dateStart = where.data_internacao?.gte ?? null
      const dateEnd = where.data_internacao?.lte ?? null
      const prestador = request.query.prestador?.trim() || null
      const [clinics, groups, metrics, municipalityCosts] = await Promise.all([
        prisma.clinicas.findMany({
          select: { id: true, nome: true },
          orderBy: { id: "asc" },
        }),
        prisma.internacoes.groupBy({
          by: ["clinica_id", "status"],
          where,
          _count: { _all: true },
        }),
        prisma.$queryRaw<{
          clinica_id: number
          permanencia_media_dias: number | null
          obitos: number
          total: number
          custo_aih_medio: string | null
          custos_aih_considerados: number
          primeira_data: string
          ultima_data: string
        }[]>`
          SELECT
            i."clinica_id",
            ROUND(
              AVG(i."data_alta" - i."data_internacao")
                FILTER (WHERE i."data_alta" IS NOT NULL),
              1
            )::double precision AS "permanencia_media_dias",
            COUNT(*) FILTER (WHERE i."tipo_alta" = 'Óbito')::int AS obitos,
            COUNT(*)::int AS total,
            ROUND(AVG(i."custo_aih"), 2)::text AS "custo_aih_medio",
            COUNT(i."custo_aih")::int AS "custos_aih_considerados",
            MIN(i."data_internacao")::text AS primeira_data,
            MAX(i."data_internacao")::text AS ultima_data
          FROM "Internacoes" i
          WHERE (${clinicId}::int IS NULL OR i."clinica_id" = ${clinicId})
            AND (${dateStart}::date IS NULL OR i."data_internacao" >= ${dateStart}::date)
            AND (${dateEnd}::date IS NULL OR i."data_internacao" <= ${dateEnd}::date)
            AND (${prestador}::text IS NULL OR i."prestador" = ${prestador})
          GROUP BY i."clinica_id"
        `,
        prisma.$queryRaw<{
          municipio: string
          clinica_id: number
          clinica_nome: string
          custo_aih_total: string | null
          custos_aih_considerados: number
          internacoes: number
        }[]>`
          SELECT
            COALESCE(i."municipio_atendimento", p."municipio") AS municipio,
            i."clinica_id",
            c."nome" AS "clinica_nome",
            SUM(i."custo_aih")::text AS "custo_aih_total",
            COUNT(i."custo_aih")::int AS "custos_aih_considerados",
            COUNT(*)::int AS internacoes
          FROM "Internacoes" i
          JOIN "Pacientes" p ON p."id" = i."paciente_id"
          JOIN "Clinicas" c ON c."id" = i."clinica_id"
          WHERE (${clinicId}::int IS NULL OR i."clinica_id" = ${clinicId})
            AND (${dateStart}::date IS NULL OR i."data_internacao" >= ${dateStart}::date)
            AND (${dateEnd}::date IS NULL OR i."data_internacao" <= ${dateEnd}::date)
            AND (${prestador}::text IS NULL OR i."prestador" = ${prestador})
          GROUP BY COALESCE(i."municipio_atendimento", p."municipio"), i."clinica_id", c."nome"
          ORDER BY municipio ASC, i."clinica_id" ASC
        `,
      ])
      const counts = new Map<number, ClinicStatusCounts>()
      for (const group of groups) {
        const current = counts.get(group.clinica_id) ?? {
          internado: 0,
          alta: 0,
        }
        if (group.status === "Internado") {
          current.internado = group._count._all
        } else {
          current.alta = group._count._all
        }
        counts.set(group.clinica_id, current)
      }

      const data = clinics.map((clinic) => ({
        clinica_id: clinic.id,
        clinica_nome: clinic.nome,
        ...(counts.get(clinic.id) ?? { internado: 0, alta: 0 }),
        permanencia_media_dias:
          metrics.find((metric) => metric.clinica_id === clinic.id)
            ?.permanencia_media_dias ?? null,
        custo_aih_medio:
          metrics.find((metric) => metric.clinica_id === clinic.id)
            ?.custo_aih_medio ?? null,
        custos_aih_considerados:
          metrics.find((metric) => metric.clinica_id === clinic.id)
            ?.custos_aih_considerados ?? 0,
      }))
      const internado = data.reduce(
        (total, clinic) => total + clinic.internado,
        0,
      )
      const alta = data.reduce((total, clinic) => total + clinic.alta, 0)
      const total = metrics.reduce((sum, metric) => sum + metric.total, 0)
      const obitos = metrics.reduce((sum, metric) => sum + metric.obitos, 0)
      const taxaObito = total ? Number(((obitos / total) * 100).toFixed(1)) : 0
      const costs = sumCosts(municipalityCosts)
      const firstDate = metrics.map((metric) => metric.primeira_data).filter(Boolean).sort()[0]
      const lastDate = metrics.map((metric) => metric.ultima_data).filter(Boolean).sort().pop()
      const period = {
        inicio: request.query.data_internacao_gte ?? firstDate ?? null,
        fim: request.query.data_internacao_lte ?? lastDate ?? null,
      }
      if (request.query.formato === "csv") {
        const rows = [
          ["Início", "Fim", "Prestador", "Clínica selecionada"],
          [period.inicio, period.fim, request.query.prestador ?? "Todos", clinics.find((clinic) => clinic.id === clinicId)?.nome ?? "Todas"],
          [],
          ["Internações", "Internados", "Altas", "Com custo", "Custo AIH total (R$)", "Custo AIH médio (R$)"],
          [total, internado, alta, costs.considered, csvAmount(costs.total), csvAmount(costs.average)],
          [],
          ["Município da internação", "Clínica", "Internações", "Com custo", "Custo AIH total (R$)"],
          ...municipalityCosts.map((group) => [group.municipio, group.clinica_nome, group.internacoes, group.custos_aih_considerados, csvAmount(group.custo_aih_total)]),
        ]
        await recordAudit(prisma, request)
        return reply.type("text/csv; charset=utf-8").header("Content-Disposition", 'attachment; filename="custos-internacao.csv"').send(serializeCsv(rows))
      }
      return {
        total,
        internado,
        alta,
        taxa_obito: taxaObito,
        periodo: period,
        custo_aih_total: costs.total,
        custo_aih_medio: costs.average,
        custos_aih_considerados: costs.considered,
        data,
        custo_por_municipio_clinica: municipalityCosts,
      }
    },
  )

  app.post<{ Body: AdmissionRegistrationInput }>(
    "/api/admissions/register",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["paciente", "internacao"],
          properties: {
            paciente: {
              type: "object",
              additionalProperties: false,
              required: [
                "nome",
                "cpf_cns",
                "municipio",
                "data_nascimento",
                "genero",
              ],
              properties: patientFields,
            },
            internacao: {
              type: "object",
              additionalProperties: false,
              required: [
                "clinica_id",
                "data_internacao",
                "solicitante",
                "meio",
                "prestador",
                "carater",
                "cid",
                "status",
              ],
              properties: admissionRegistrationFields,
            },
          },
        },
      },
    },
    async (request, reply) => {
      const patientInput = {
        ...normalizePatient(request.body.paciente),
        data_nascimento: parseBirthDate(request.body.paciente.data_nascimento),
        genero: request.body.paciente.genero,
      }
      const admissionDate = parseIsoDate(
        request.body.internacao.data_internacao,
        "data_internacao",
      )!
      const dischargeDate = parseIsoDate(
        request.body.internacao.data_alta,
        "data_alta",
      )
      const dateError = validateAdmissionDates(
        request.body.internacao.status,
        admissionDate,
        dischargeDate,
      )
      if (dateError) {
        return reply
          .status(400)
          .send({ error: "INVALID_ADMISSION", message: dateError })
      }
      const details = admissionDetails(request.body.internacao)

      const selectPatient = {
        id: true,
        nome: true,
        cpf_cns: true,
        municipio: true,
        data_nascimento: true,
        genero: true,
      } as const
      const existingPatient = await prisma.pacientes.findUnique({
        where: { cpf_cns: patientInput.cpf_cns },
        select: selectPatient,
      })
      if (existingPatient) {
        return reply.status(409).send({
          error: "PATIENT_EXISTS",
          patient: existingPatient,
        })
      }

      try {
        const admission = await prisma.$transaction(async (transaction) => {
          const patient = await transaction.pacientes.create({
            data: patientInput,
            select: { id: true },
          })
          const created = await transaction.internacoes.create({
            data: {
              paciente_id: patient.id,
              clinica_id: request.body.internacao.clinica_id,
              data_internacao: admissionDate,
              data_alta: dischargeDate,
              tipo_alta: request.body.internacao.tipo_alta?.trim() || null,
              ...details,
              status: request.body.internacao.status,
            },
            select: admissionSelect,
          })
          await recordAudit(transaction, request, created.id)
          return created
        })
        return reply.status(201).send(admission)
      } catch (error) {
        if (prismaErrorCode(error) === "P2002") {
          const patient = await prisma.pacientes.findUnique({
            where: { cpf_cns: patientInput.cpf_cns },
            select: selectPatient,
          })
          if (patient) {
            return reply.status(409).send({
              error: "PATIENT_EXISTS",
              patient,
            })
          }
        }
        if (prismaErrorCode(error) === "P2003") {
          return reply.status(404).send({
            error: "RELATED_RECORD_NOT_FOUND",
            message: "Paciente ou clínica não encontrados.",
          })
        }
        throw error
      }
    },
  )

  app.get<{ Params: AdmissionParams }>(
    "/api/admissions/:id",
    { schema: { params: idParamSchema } },
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      const admission = await prisma.internacoes.findUnique({
        where: { id },
        select: admissionSelect,
      })
      if (!admission) {
        return reply
          .status(404)
          .send({ error: "NOT_FOUND", message: "Internação não encontrada." })
      }
      return admission
    },
  )

  app.delete<{ Params: AdmissionParams }>(
    "/api/admissions/:id",
    { schema: { params: idParamSchema } },
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      try {
        await mutate(request, (store) => store.internacoes.delete({ where: { id } }), () => id)
        return reply.status(204).send()
      } catch (error) {
        if (prismaErrorCode(error) === "P2025") {
          return reply.status(404).send({
            error: "NOT_FOUND",
            message: "Internação não encontrada.",
          })
        }
        throw error
      }
    },
  )

  app.post<{ Body: AdmissionInput }>(
    "/api/admissions",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["paciente_id", "clinica_id", "data_internacao", "status"],
          properties: admissionFields,
        },
      },
    },
    async (request, reply) => {
      const admissionDate = parseIsoDate(
        request.body.data_internacao,
        "data_internacao",
      )
      const dischargeDate = parseIsoDate(request.body.data_alta, "data_alta")
      const dateError = validateAdmissionDates(
        request.body.status,
        admissionDate!,
        dischargeDate,
      )
      if (dateError) {
        return reply
          .status(400)
          .send({ error: "INVALID_ADMISSION", message: dateError })
      }

      try {
        const admission = await mutate(request, (store) => store.internacoes.create({
          data: {
            paciente_id: request.body.paciente_id,
            clinica_id: request.body.clinica_id,
            data_internacao: admissionDate!,
            data_alta: dischargeDate,
            tipo_alta: request.body.tipo_alta?.trim() || null,
            ...admissionDetails(request.body),
            status: request.body.status,
          },
          select: admissionSelect,
        }), (created) => created.id)
        return reply.status(201).send(admission)
      } catch (error) {
        if (prismaErrorCode(error) === "P2003") {
          return reply.status(404).send({
            error: "RELATED_RECORD_NOT_FOUND",
            message: "Paciente ou clínica não encontrados.",
          })
        }
        throw error
      }
    },
  )

  app.patch<{
    Params: AdmissionParams
    Body: AdmissionPatch
  }>(
    "/api/admissions/:id",
    {
      schema: {
        params: idParamSchema,
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: admissionPatchFields,
        },
      },
    },
    async (request, reply) => {
      const id = Number(request.params.id)
      if (!Number.isSafeInteger(id)) {
        return reply
          .status(400)
          .send({ error: "INVALID_ID", message: "ID inválido." })
      }

      const current = await prisma.internacoes.findUnique({ where: { id } })
      if (!current) {
        return reply
          .status(404)
          .send({ error: "NOT_FOUND", message: "Internação não encontrada." })
      }

      const admissionDate =
        request.body.data_internacao === undefined
          ? current.data_internacao
          : parseIsoDate(request.body.data_internacao, "data_internacao")!
      const dischargeDate =
        request.body.data_alta === undefined
          ? current.data_alta
          : parseIsoDate(request.body.data_alta, "data_alta")
      const status = request.body.status ?? current.status
      const dateError = validateAdmissionDates(
        status,
        admissionDate,
        dischargeDate,
      )
      if (dateError) {
        return reply
          .status(400)
          .send({ error: "INVALID_ADMISSION", message: dateError })
      }
      const details = admissionPatchDetails(request.body)

      try {
        return await mutate(request, (store) => store.internacoes.update({
          where: { id, status: current.status, data_internacao: current.data_internacao, data_alta: current.data_alta },
          data: {
            ...(request.body.paciente_id !== undefined
              ? { paciente_id: request.body.paciente_id }
              : {}),
            ...(request.body.clinica_id !== undefined
              ? { clinica_id: request.body.clinica_id }
              : {}),
            ...(request.body.data_internacao !== undefined
              ? { data_internacao: admissionDate }
              : {}),
            ...(request.body.data_alta !== undefined
              ? { data_alta: dischargeDate }
              : {}),
            ...(request.body.tipo_alta !== undefined
              ? { tipo_alta: request.body.tipo_alta?.trim() || null }
              : {}),
            ...details,
            ...(request.body.status !== undefined ? { status } : {}),
          },
          select: admissionSelect,
        }), () => id)
      } catch (error) {
        if (prismaErrorCode(error) === "P2025") {
          if (await prisma.internacoes.findUnique({ where: { id }, select: { id: true } })) {
            return reply.status(409).send({ error: "ADMISSION_CHANGED", message: "A internação foi alterada. Reabra o registro para editar." })
          }
          return reply
            .status(404)
            .send({ error: "NOT_FOUND", message: "Internação não encontrada." })
        }
        if (prismaErrorCode(error) === "P2003") {
          return reply.status(404).send({
            error: "RELATED_RECORD_NOT_FOUND",
            message: "Paciente ou clínica não encontrados.",
          })
        }
        throw error
      }
    },
  )

  return app
}

async function startServer() {
  const connectionString = process.env.DATABASE_URL
  const apiToken = process.env.API_BEARER_TOKEN

  if (!connectionString) {
    throw new Error("DATABASE_URL não foi definida.")
  }

  if (!apiToken || Buffer.byteLength(apiToken) < 32) {
    throw new Error("API_BEARER_TOKEN deve ter pelo menos 32 bytes.")
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  })
  const localUsers = process.env.LOCAL_AUTH_FILE ? loadLocalUsers(process.env.LOCAL_AUTH_FILE) : undefined
  const app = createApiApp(prisma, apiToken, { localUsers, origin: process.env.LOCAL_AUTH_ORIGIN, audit: true })

  async function shutdown(signal: string) {
    console.info(`Encerrando API (${signal}).`)

    await app.close()

    await prisma.$disconnect()
  }

  process.once("SIGINT", () => void shutdown("SIGINT"))
  process.once("SIGTERM", () => void shutdown("SIGTERM"))

  try {
    await app.listen({ host: "127.0.0.1", port: 3001 })
    console.info("API de pacientes disponível em http://127.0.0.1:3001")
  } catch (error) {
    await prisma.$disconnect()
    console.error(
      "Não foi possível iniciar a API:",
      error instanceof Error ? error.message : error,
    )
    process.exitCode = 1
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  void startServer()
}
