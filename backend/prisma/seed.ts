import { PrismaPg } from '@prisma/adapter-pg';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL não foi definida.');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });
const headers = [
  'Nome',
  'CPF/CNS',
  'Município',
  'Clínica',
  'Data Internação',
  'Data Alta',
  'Tipo Alta',
  'Status',
];
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));

type InternacaoCsv = {
  nome: string;
  cpfCns: string;
  municipio: string;
  clinica: string;
  dataInternacao: Date;
  dataAlta: Date | null;
  tipoAlta: string | null;
  status: 'Internado' | 'Alta';
};

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (quoted) {
      if (character === '"') {
        if (line[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === ';') {
      fields.push(field.trim());
      field = '';
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === '"') {
      throw new Error(`aspas inesperadas na coluna ${fields.length + 1}`);
    } else {
      field += character;
    }
  }

  if (quoted) {
    throw new Error('campo entre aspas não foi fechado');
  }

  fields.push(field.trim());
  return fields;
}

function parseDate(value: string, field: string): Date | null {
  if (!value) return null;

  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) {
    throw new Error(`${field} deve estar no formato DD/MM/AAAA`);
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`${field} contém uma data inválida: ${value}`);
  }

  return date;
}

function parseRecord(fields: string[]): InternacaoCsv {
  if (fields.length !== headers.length) {
    throw new Error(`esperadas ${headers.length} colunas, encontradas ${fields.length}`);
  }

  const [nome, cpfCns, municipio, clinica, dataInternacaoRaw, dataAltaRaw, tipoAlta, status] =
    fields;

  if (!nome || !cpfCns || !municipio || !clinica || !dataInternacaoRaw || !status) {
    throw new Error('faltam campos obrigatórios');
  }

  if (status !== 'Internado' && status !== 'Alta') {
    throw new Error(`status inválido: ${status}`);
  }

  const dataInternacao = parseDate(dataInternacaoRaw, 'Data Internação');
  const dataAlta = parseDate(dataAltaRaw, 'Data Alta');

  if (!dataInternacao) {
    throw new Error('Data Internação é obrigatória');
  }
  if (status === 'Alta' && !dataAlta) {
    throw new Error('registro com status Alta precisa de Data Alta');
  }
  if (status === 'Internado' && dataAlta) {
    throw new Error('registro com status Internado não pode ter Data Alta');
  }
  if (dataAlta && dataAlta < dataInternacao) {
    throw new Error('Data Alta é anterior à Data Internação');
  }

  return {
    nome,
    cpfCns,
    municipio,
    clinica,
    dataInternacao,
    dataAlta,
    tipoAlta: tipoAlta || null,
    status,
  };
}

async function importarInternacao(registro: InternacaoCsv): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const clinica = await transaction.clinicas.upsert({
      where: { nome: registro.clinica },
      update: {},
      create: { nome: registro.clinica },
    });

    const paciente = await transaction.pacientes.upsert({
      where: { cpf_cns: registro.cpfCns },
      update: { nome: registro.nome, municipio: registro.municipio },
      create: {
        nome: registro.nome,
        cpf_cns: registro.cpfCns,
        municipio: registro.municipio,
      },
    });

    await transaction.internacoes.create({
      data: {
        paciente_id: paciente.id,
        clinica_id: clinica.id,
        data_internacao: registro.dataInternacao,
        data_alta: registro.dataAlta,
        tipo_alta: registro.tipoAlta,
        status: registro.status,
      },
    });
  });
}

async function main(): Promise<void> {
  const filePath = path.resolve(scriptDirectory, '../data/dados_internacao.csv');
  const fileContent = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = fileContent.split(/\r?\n/);
  const header = parseCsvLine(lines[0] ?? '');

  if (header.length !== headers.length || header.some((value, index) => value !== headers[index])) {
    throw new Error(`cabeçalho CSV inesperado: ${header.join(';')}`);
  }

  let imported = 0;
  let failed = 0;

  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) continue;

    try {
      const fields = parseCsvLine(line);
      const record = parseRecord(fields);
      await importarInternacao(record);
      imported += 1;
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Falha na linha ${index + 1}: ${message}`);
    }
  }

  console.log(`Importação encerrada: ${imported} registro(s) importado(s), ${failed} falha(s).`);

  if (failed > 0) {
    throw new Error('A importação terminou com falhas; consulte as linhas informadas acima.');
  }
}

main()
  .catch((error: unknown) => {
    console.error('Erro na importação:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
