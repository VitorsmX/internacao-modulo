export type AdmissionStatus = "Internado" | "Alta"

export interface Patient {
  id: number

  nome: string

  cpf_cns: string

  municipio: string

  _count?: { internacoes: number }
}

export interface Clinic {
  id: number

  nome: string

  _count?: { internacoes: number }
}

export interface Admission {
  id: number

  paciente_id: number

  clinica_id: number

  data_internacao: string

  data_alta: string | null

  tipo_alta: string | null

  status: AdmissionStatus

  paciente: Patient

  clinica: Clinic
}

export interface Pagination {
  page: number

  pageSize: number

  total: number

  totalPages: number
}

export interface Paginated<T> {
  data: T[]

  pagination: Pagination
}

export interface AdmissionQuery {
  page?: number

  pageSize?: number

  search?: string

  status?: AdmissionStatus

  paciente_id?: number

  clinica_id?: number

  data_internacao_gte?: string

  data_internacao_lte?: string
}

export interface AdmissionSummaryQuery {
  clinica_id?: number

  data_internacao_gte?: string

  data_internacao_lte?: string
}

export interface AdmissionSummary {
  total: number

  internado: number

  alta: number

  data: Array<{
    clinica_id: number

    clinica_nome: string

    internado: number

    alta: number
  }>
}

export interface DailyAdmissions {
  data: Array<{
    clinica_id: number
    clinica_nome: string
    dias: Array<{
      data: string
      total: number
    }>
  }>
}

export interface PatientInput {
  nome: string

  cpf_cns: string

  municipio: string
}

export interface AdmissionInput {
  paciente_id: number

  clinica_id: number

  data_internacao: string

  data_alta?: string | null

  tipo_alta?: string | null

  status: AdmissionStatus
}

export interface AdmissionRegistrationInput {
  paciente: PatientInput

  internacao: Omit<AdmissionInput, "paciente_id">
}

export interface ExistingPatientConflict {
  error: "PATIENT_EXISTS"

  patient: Pick<Patient, "id" | "nome" | "cpf_cns" | "municipio">
}

export class ApiError extends Error {
  constructor(
    readonly status: number,

    message: string,

    readonly code?: string,
  ) {
    super(message)

    this.name = "ApiError"
  }
}

async function send(
  path: string,

  method = "GET",

  body?: unknown,
): Promise<Response> {
  return fetch(path, {
    method,

    headers: {
      Accept: "application/json",

      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },

    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

async function responseBody(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isPatientConflict(value: unknown): value is ExistingPatientConflict {
  if (!isRecord(value) || value.error !== "PATIENT_EXISTS") return false
  const patient = value.patient
  return (
    isRecord(patient) &&
    typeof patient.id === "number" &&
    typeof patient.nome === "string" &&
    typeof patient.cpf_cns === "string" &&
    typeof patient.municipio === "string"
  )
}

function assertSuccessful<T>(response: Response, body: unknown): T {
  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.message === "string"
        ? body.message
        : response.statusText || `A API respondeu com HTTP ${response.status}.`

    const code =
      isRecord(body) && typeof body.error === "string" ? body.error : undefined

    throw new ApiError(response.status, message, code)
  }

  return body as T
}

function queryString(query: object): string {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value))
    }
  }

  const serialized = params.toString()

  return serialized ? `?${serialized}` : ""
}

export async function listAdmissions(
  query: AdmissionQuery = {},
): Promise<Paginated<Admission>> {
  const response = await send(`/api/admissions${queryString(query)}`)

  return assertSuccessful<Paginated<Admission>>(
    response,

    await responseBody(response),
  )
}

export async function getAdmissionSummary(
  query: AdmissionSummaryQuery = {},
): Promise<AdmissionSummary> {
  const response = await send(`/api/admissions/summary${queryString(query)}`)

  return assertSuccessful<AdmissionSummary>(
    response,

    await responseBody(response),
  )
}

export async function getDailyAdmissions(query: {
  data_internacao_gte: string
  data_internacao_lte: string
  clinica_id?: number
}): Promise<DailyAdmissions> {
  const response = await send(`/api/admissions/daily${queryString(query)}`)

  return assertSuccessful<DailyAdmissions>(
    response,
    await responseBody(response),
  )
}

export async function listClinics(): Promise<Clinic[]> {
  const pageSize = 100

  const clinics: Clinic[] = []

  let page = 1

  let totalPages = 1

  while (page <= totalPages) {
    const response = await send(
      `/api/clinics${queryString({ page, pageSize })}`,
    )

    const result = assertSuccessful<Paginated<Clinic>>(
      response,

      await responseBody(response),
    )

    clinics.push(...result.data)

    totalPages = result.pagination.totalPages

    page += 1
  }

  return clinics
}

export async function registerAdmission(
  input: AdmissionRegistrationInput,
): Promise<Admission | ExistingPatientConflict> {
  const response = await send(
    "/api/admissions/register",

    "POST",

    input,
  )
  const body = await responseBody(response)
  if (response.status === 409 && isPatientConflict(body)) {
    return body
  }

  return assertSuccessful<Admission>(response, body)
}

export async function createAdmission(
  input: AdmissionInput,
): Promise<Admission> {
  const response = await send("/api/admissions", "POST", input)

  return assertSuccessful<Admission>(response, await responseBody(response))
}

export async function updateAdmission(
  id: number,
  input: Partial<Omit<AdmissionInput, "paciente_id">>,
): Promise<Admission> {
  const response = await send(`/api/admissions/${id}`, "PATCH", input)

  return assertSuccessful<Admission>(response, await responseBody(response))
}

export async function updatePatient(
  id: number,

  input: Partial<PatientInput>,
): Promise<Patient> {
  const response = await send(
    `/api/patients/${id}`,

    "PATCH",

    input,
  )

  return assertSuccessful<Patient>(response, await responseBody(response))
}

async function allAdmissions(query: AdmissionQuery): Promise<Admission[]> {
  const pageSize = Math.min(query.pageSize ?? 100, 100)

  const first = await listAdmissions({ ...query, page: 1, pageSize })

  const admissions = [...first.data]

  for (let page = 2; page <= first.pagination.totalPages; page += 1) {
    const result = await listAdmissions({ ...query, page, pageSize })

    admissions.push(...result.data)
  }

  return admissions
}

function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value)

  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function admissionsToCsv(admissions: Admission[]): string {
  const rows = [
    [
      "ID",

      "Paciente",

      "CPF/CNS",

      "Município",

      "Clínica",

      "Data de internação",

      "Data de alta",

      "Tipo de alta",

      "Status",
    ],

    ...admissions.map((admission) => [
      admission.id,

      admission.paciente.nome,

      admission.paciente.cpf_cns,

      admission.paciente.municipio,

      admission.clinica.nome,

      admission.data_internacao,

      admission.data_alta,

      admission.tipo_alta,

      admission.status,
    ]),
  ]

  return rows.map((row) => row.map(csvCell).join(";")).join("\n")
}

export async function getAdmissionsCsv(
  query: AdmissionQuery = {},
): Promise<string> {
  return admissionsToCsv(await allAdmissions(query))
}

export function admissionSummaryToCsv(summary: AdmissionSummary): string {
  const rows = [
    ["Clínica", "Internado", "Alta", "Total"],

    ...summary.data.map((clinic) => [
      clinic.clinica_nome,

      clinic.internado,

      clinic.alta,

      clinic.internado + clinic.alta,
    ]),
  ]

  return rows.map((row) => row.map(csvCell).join(";")).join("\n")
}
