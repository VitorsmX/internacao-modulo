import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { PrismaPg } from '@prisma/adapter-pg'
import 'dotenv/config'
import { PrismaClient } from '../generated/prisma/client'

const headers = [
  'Nome', 'CPF/CNS', 'Município', 'Clínica', 'Data Internação', 'Data Alta', 'Tipo Alta', 'Status',
]

class SourceError extends Error {}

type LegacyPatient = { nome: string; cpf_cns: string; municipio: string }
type LegacyAdmission = {
  document: string
  municipality: string
  clinic: string
  admittedAt: Date
  dischargedAt: Date | null
  dischargeType: string | null
  status: 'Internado' | 'Alta'
}

const clinicNames = new Map([
  ['Obstetrica', 'Obstétrica'],
  ['Cirurgica', 'Cirúrgica'],
  ['Medica', 'Médica'],
])
const dischargeTypes = new Map([['Obito', 'Óbito'], ['Transferencia', 'Transferência']])

function clean(value: string) {
  return value.trim().normalize('NFC')
}

function parseCsvLine(line: string) {
  const fields: string[] = []
  let field = ''
  let quoted = false

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    if (quoted && character === '"' && line[index + 1] === '"') {
      field += '"'
      index += 1
    } else if (character === '"') {
      if (!quoted && field) throw new SourceError('aspas inesperadas no CSV')
      quoted = !quoted
    } else if (!quoted && character === ';') {
      fields.push(clean(field))
      field = ''
    } else {
      field += character
    }
  }

  if (quoted) throw new SourceError('campo entre aspas não foi fechado')
  fields.push(clean(field))
  return fields
}

function readSource(file: string, label: string) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file))
  } catch {
    throw new SourceError('Não foi possível ler ' + label + ' em UTF-8.')
  }
}

function parseDate(value: string) {
  if (!value) return null
  const formatted = value.includes('/') ? value.split('/').reverse().join('-') : value
  const date = new Date(formatted + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(formatted) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== formatted) {
    throw new SourceError('data inválida')
  }
  return date
}

function patient(name: string, document: string, municipality: string): LegacyPatient {
  if (!name || name.length > 200 || !document || document.length > 20 || !municipality || municipality.length > 120) {
    throw new SourceError('cadastro de paciente inválido')
  }
  return { nome: name, cpf_cns: document, municipio: municipality }
}

function admission(
  document: string, municipality: string, clinic: string, start: string, end: string, discharge: string, status: string,
): LegacyAdmission {
  const admittedAt = parseDate(start)
  const dischargedAt = parseDate(end)
  if (!clinic || clinic.length > 100 || !admittedAt || discharge.length > 100) {
    throw new SourceError('dados da internação inválidos')
  }
  if (status !== 'Internado' && status !== 'Alta') throw new SourceError('status inválido')
  if ((status === 'Alta') !== Boolean(dischargedAt) || (dischargedAt && dischargedAt < admittedAt)) {
    throw new SourceError('status e datas incompatíveis')
  }
  return {
    document, municipality, clinic: clinicNames.get(clinic) ?? clinic, admittedAt, dischargedAt,
    dischargeType: (dischargeTypes.get(discharge) ?? discharge) || null, status,
  }
}

function readCsv(file: string) {
  const [header, ...lines] = readSource(file, 'o CSV').split(/\r?\n/)
  if (JSON.stringify(parseCsvLine(header)) !== JSON.stringify(headers)) {
    throw new SourceError('Cabeçalho inesperado no CSV de internações.')
  }
  const patients = new Map<string, LegacyPatient>()
  const admissions = lines.flatMap((line, index) => {
    if (!line.trim()) return []
    try {
      const fields = parseCsvLine(line)
      if (fields.length !== headers.length) throw new SourceError('quantidade de colunas inválida')
      const [name, document, municipality, clinic, start, end, discharge, status] = fields
      patients.set(document, patient(name, document, municipality))
      return [admission(document, municipality, clinic, start, end, discharge, status)]
    } catch (error) {
      const reason = error instanceof SourceError ? error.message : 'linha inválida'
      throw new SourceError('CSV, linha ' + (index + 2) + ' — ' + reason + '.')
    }
  })
  return { patients, admissions }
}

function copyValue(value: string) {
  if (value === '\\N') return ''
  const escapes: Record<string, string> = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' }
  return clean(value.replace(/\\(?:x([0-9a-f]{1,2})|([0-7]{1,3})|(.))/gi, (_, hex, octal, character) => {
    if (hex || octal) return String.fromCharCode(parseInt(hex ?? octal, hex ? 16 : 8))
    return escapes[character] ?? character
  }))
}

function readCopy(lines: string[], table: string, columns: string[]) {
  const prefix = 'COPY public."' + table + '" ('
  const start = lines.findIndex((line) => line.startsWith(prefix) && line.endsWith(') FROM stdin;'))
  if (start < 0) throw new SourceError('Bloco COPY ausente no SQL para ' + table + '.')
  const fields = lines[start].slice(prefix.length, -') FROM stdin;'.length).split(', ').map((field) => field.replace(/"/g, ''))
  if (columns.some((column) => !fields.includes(column))) {
    throw new SourceError('Colunas esperadas ausentes no SQL para ' + table + '.')
  }
  const end = lines.indexOf('\\.', start + 1)
  if (end < 0) throw new SourceError('Bloco COPY incompleto para ' + table + '.')
  return lines.slice(start + 1, end).map((line) => {
    const values = line.split('\t').map(copyValue)
    if (values.length !== fields.length) throw new SourceError('Registro COPY inválido em ' + table + '.')
    return Object.fromEntries(fields.map((field, index) => [field, values[index]]))
  })
}

function eventKey(record: LegacyAdmission) {
  return JSON.stringify([record.document, record.clinic, record.admittedAt, record.dischargedAt, record.status, record.dischargeType])
}

function reconcile(file: string, csvAdmissions: LegacyAdmission[]) {
  const lines = readSource(file, 'o SQL').split(/\r?\n/)
  const clinics = new Map(readCopy(lines, 'Clinicas', ['id', 'nome']).map((row) => [row.id, row.nome]))
  const patients = new Map(readCopy(lines, 'Pacientes', ['id', 'nome', 'cpf_cns', 'municipio']).map((row) => [
    row.id, patient(row.nome, row.cpf_cns, row.municipio),
  ]))
  const records = readCopy(lines, 'Internacoes', [
    'paciente_id', 'clinica_id', 'data_internacao', 'data_alta', 'tipo_alta', 'status',
  ])
  const usedPatients = new Map<string, LegacyPatient>()
  const remaining = new Map<string, number>()
  for (const row of records) {
    const person = patients.get(row.paciente_id)
    const clinic = clinics.get(row.clinica_id)
    if (!person || !clinic) throw new SourceError('Vínculo de paciente ou clínica ausente no SQL.')
    usedPatients.set(person.cpf_cns, person)
    const key = eventKey(admission(
      person.cpf_cns, person.municipio, clinic, row.data_internacao, row.data_alta, row.tipo_alta, row.status,
    ))
    remaining.set(key, (remaining.get(key) ?? 0) + 1)
  }
  for (const record of csvAdmissions) {
    const key = eventKey(record)
    const count = remaining.get(key)
    if (!count) throw new SourceError('Há uma internação no CSV sem correspondência no SQL.')
    if (count === 1) remaining.delete(key)
    else remaining.set(key, count - 1)
  }
  if (remaining.size) throw new SourceError('Há internações no SQL sem correspondência no CSV.')
  return usedPatients
}

async function main() {
  const { values } = parseArgs({ options: { csv: { type: 'string' }, sql: { type: 'string' } } })
  const csv = readCsv(values.csv ?? fileURLToPath(new URL('../data/dados_internacao.csv', import.meta.url)))
  const patients = values.sql ? reconcile(values.sql, csv.admissions) : csv.patients
  const clinics = [...new Set(csv.admissions.map(({ clinic }) => clinic))]
  if (!csv.admissions.length) throw new SourceError('Os arquivos não contêm internações.')
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new SourceError('DATABASE_URL não foi definida.')

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  try {
    const inserted = await prisma.$transaction(async (transaction) => {
      await transaction.clinicas.createMany({ data: clinics.map((nome) => ({ nome })), skipDuplicates: true })
      await transaction.pacientes.createMany({ data: [...patients.values()], skipDuplicates: true })
      const clinicIds = new Map((await transaction.clinicas.findMany({
        where: { nome: { in: clinics } }, select: { id: true, nome: true },
      })).map(({ id, nome }) => [nome, id]))
      const patientIds = new Map((await transaction.pacientes.findMany({
        where: { cpf_cns: { in: [...patients.keys()] } }, select: { id: true, cpf_cns: true },
      })).map(({ id, cpf_cns }) => [cpf_cns, id]))
      const occurrences = new Map<string, number>()
      return transaction.internacoes.createMany({
        data: csv.admissions.map((record) => {
          const key = eventKey(record)
          const occurrence = (occurrences.get(key) ?? 0) + 1
          occurrences.set(key, occurrence)
          return {
            paciente_id: patientIds.get(record.document)!,
            clinica_id: clinicIds.get(record.clinic)!,
            municipio_atendimento: record.municipality,
            data_internacao: record.admittedAt,
            data_alta: record.dischargedAt,
            tipo_alta: record.dischargeType,
            status: record.status,
            chave_legado: createHash('sha256').update(JSON.stringify([key, occurrence])).digest('hex'),
          }
        }),
        skipDuplicates: true,
      })
    }, { timeout: 30_000 })
    console.info(JSON.stringify({
      clinicas: clinics.length, pacientes: patients.size, internacoesNosArquivos: csv.admissions.length,
      inseridas: inserted.count, jaImportadas: csv.admissions.length - inserted.count,
    }))
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof SourceError ? error.message : 'Falha ao importar os arquivos. A transação foi desfeita.')
  process.exitCode = 1
})
