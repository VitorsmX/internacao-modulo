export type AdmissionStatus = 'Internado' | 'Alta'
export type PatientGender = 'Feminino' | 'Masculino' | 'Outro' | 'Não informado'
export type Role = 'consulta' | 'operador' | 'administrador'
export type Session = { user: { name: string; role: Role } | null; requiresLogin: boolean }

export interface Patient {
  id: number
  nome: string
  cpf_cns: string
  municipio: string
  data_nascimento?: string | null
  genero?: PatientGender | null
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
  municipio_atendimento: string | null
  custo_aih: string | null
  solicitante: string | null
  data_avaliacao: string | null
  meio: string | null
  prestador: string | null
  carater: string | null
  cid: string | null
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

export interface AdmissionSummaryQuery {
  clinica_id?: number
  data_internacao_gte?: string
  data_internacao_lte?: string
  prestador?: string
}

export interface AdmissionQuery extends AdmissionSummaryQuery {
  page?: number
  pageSize?: number
  search?: string
  status?: AdmissionStatus
  paciente_id?: number
  custo_pendente?: boolean
}

export interface AdmissionSummary {
  total: number
  internado: number
  alta: number
  taxa_obito: number
  periodo: { inicio: string | null; fim: string | null }
  custo_aih_total: string | null
  custo_aih_medio: string | null
  custos_aih_considerados: number
  data: Array<{
    clinica_id: number
    clinica_nome: string
    internado: number
    alta: number
    permanencia_media_dias: number | null
    custo_aih_medio: string | null
    custos_aih_considerados: number
  }>
  custo_por_municipio_clinica: Array<{
    municipio: string
    clinica_id: number
    clinica_nome: string
    internacoes: number
    custo_aih_total: string | null
    custos_aih_considerados: number
  }>
}

export interface DailyAdmissions {
  data: Array<{ clinica_id: number; clinica_nome: string; dias: Array<{ data: string; total: number }> }>
}

export interface PatientInput {
  nome: string
  cpf_cns: string
  municipio: string
  data_nascimento?: string
  genero?: PatientGender
}

export interface AdmissionInput {
  paciente_id: number
  clinica_id: number
  data_internacao: string
  data_alta?: string | null
  tipo_alta?: string | null
  status: AdmissionStatus
  custo_aih?: string | null
  solicitante?: string
  data_avaliacao?: string | null
  meio?: string
  prestador?: string
  carater?: string
  cid?: string
}

export type IdentifiedPatient = Pick<Patient, 'id' | 'nome' | 'municipio'>
export type Catalog = { municipios: string[]; cids: string[]; prestadores: string[] }
export type AdmissionRegistrationInput = {
  paciente: PatientInput & Required<Pick<PatientInput, 'data_nascimento' | 'genero'>>
  internacao: Omit<AdmissionInput, 'paciente_id'> &
    Required<Pick<AdmissionInput, 'solicitante' | 'meio' | 'prestador' | 'carater' | 'cid'>>
}
export type ExistingPatientConflict = { error: 'PATIENT_EXISTS'; patient: IdentifiedPatient }

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function send(path: string, method = 'GET', body?: unknown): Promise<Response> {
  return fetch(path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

async function responseBody(response: Response): Promise<unknown> {
  return response.json().catch(() => undefined)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function assertSuccessful<T>(response: Response, body: unknown): T {
  if (!response.ok) {
    const problem = isRecord(body) ? body : {}
    const message = typeof problem.message === 'string'
      ? problem.message
      : response.statusText || ('A API respondeu com HTTP ' + response.status + '.')
    const code = typeof problem.error === 'string' ? problem.error : undefined
    const fields = isRecord(problem.fields)
      ? Object.fromEntries(Object.entries(problem.fields).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : {}
    throw new ApiError(response.status, message, code, fields)
  }
  return body as T
}

function notifyExpired(response: Response) {
  if (response.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('internacao-session-expired'))
  }
}

async function request<T>(path: string, method = 'GET', body?: unknown) {
  const response = await send(path, method, body)
  if (!path.startsWith('/api/auth/')) notifyExpired(response)
  return assertSuccessful<T>(response, await responseBody(response))
}

function queryString(query: object) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  return params.size ? '?' + params.toString() : ''
}

export function getSession() {
  return request<Session>('/api/auth/session')
}
export function signIn(name: string, password: string) {
  return request<Session>('/api/auth/login', 'POST', { name, password })
}
export function signOut() {
  return request<void>('/api/auth/logout', 'POST')
}

export function listAdmissions(query: AdmissionQuery = {}) {
  return request<Paginated<Admission>>('/api/admissions' + queryString(query))
}
export function getAdmissionSummary(query: AdmissionSummaryQuery = {}) {
  return request<AdmissionSummary>('/api/admissions/summary' + queryString(query))
}
export function getDailyAdmissions(query: AdmissionSummaryQuery & {
  data_internacao_gte: string
  data_internacao_lte: string
}) {
  return request<DailyAdmissions>('/api/admissions/daily' + queryString(query))
}

export async function listClinics() {
  const clinics: Clinic[] = []
  let page = 1
  let totalPages = 1
  while (page <= totalPages) {
    const result = await request<Paginated<Clinic>>('/api/clinics' + queryString({ page, pageSize: 100 }))
    clinics.push(...result.data)
    totalPages = result.pagination.totalPages
    page += 1
  }
  return clinics
}

export function createClinic(nome: string) {
  return request<Clinic>('/api/clinics', 'POST', { nome })
}
export function getCatalog() {
  return request<Catalog>('/api/options')
}
export function identifyPatient(cpf_cns: string) {
  return request<IdentifiedPatient>('/api/patients/identify', 'POST', { cpf_cns })
}

export async function registerAdmission(input: AdmissionRegistrationInput): Promise<Admission | ExistingPatientConflict> {
  const response = await send('/api/admissions/register', 'POST', input)
  const body = await responseBody(response)
  if (response.status === 409 && isRecord(body) && body.error === 'PATIENT_EXISTS' &&
      isRecord(body.patient) && typeof body.patient.id === 'number') {
    return body as ExistingPatientConflict
  }
  notifyExpired(response)
  return assertSuccessful<Admission>(response, body)
}

export function createAdmission(input: AdmissionInput) {
  return request<Admission>('/api/admissions', 'POST', input)
}
type NullableDetails = 'solicitante' | 'meio' | 'prestador' | 'carater' | 'cid'
type AdmissionPatch = Partial<Omit<AdmissionInput, 'paciente_id' | NullableDetails>> &
  Partial<Record<NullableDetails, string | null>>

export function updateAdmission(id: number, input: AdmissionPatch) {
  return request<Admission>('/api/admissions/' + id, 'PATCH', input)
}
export function updatePatient(id: number, input: Partial<PatientInput>) {
  return request<Patient>('/api/patients/' + id, 'PATCH', input)
}

async function download(path: string) {
  const response = await send(path)
  notifyExpired(response)
  if (!response.ok) assertSuccessful(response, await responseBody(response))
  return response.text()
}

export function getAdmissionsCsv({ page: _page, pageSize: _size, ...query }: AdmissionQuery = {}) {
  return download('/api/admissions/export' + queryString(query))
}
export function getSummaryCsv(query: AdmissionSummaryQuery = {}) {
  return download('/api/admissions/summary' + queryString({ ...query, formato: 'csv' }))
}
