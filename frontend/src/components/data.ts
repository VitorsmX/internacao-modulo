import type { Clinic } from './ui'

export type Patient = { id: number; nome: string; doc: string; municipio: string; clinica: Clinic; admissao: string; alta: string; tipoAlta: string; status: 'Internado' | 'Alta'; custo: number }

export const municipiosInit = ['Bonito', 'Capanema', 'Capitão Poço', 'Castanhal', 'Santa Luzia do Pará', 'Salinópolis', 'Bragança', 'Ourém', 'Irituia', 'Nova Timboteua', 'Peixe-Boi', 'Primavera', 'Quatipuru', 'Santarém Novo', 'Tracuateua', 'Viseu']
export const cidsInit = ['A09 – Diarreia e gastroenterite', 'I10 – Hipertensão essencial', 'J18 – Pneumonia', 'K35 – Apendicite aguda', 'O80 – Parto único espontâneo', 'O82 – Parto por cesariana', 'E11 – Diabetes mellitus tipo 2', 'N39 – Transtornos do trato urinário', 'S72 – Fratura do fêmur', 'I21 – Infarto agudo do miocárdio', 'K80 – Colelitíase', 'J45 – Asma']
export const prestadores = ['Hospital Regional', 'Santa Casa de Misericórdia', 'Hospital Municipal']

const nomes = ['Maria das Graças Silva', 'João Batista Souza', 'Ana Paula Ferreira', 'Carlos Eduardo Lima', 'Francisca Oliveira', 'Antônio Carlos Pereira', 'Luciana Moreira', 'Raimundo Nonato Costa', 'Juliana Santos Rocha', 'Pedro Henrique Alves', 'Teresa Cristina Gomes', 'Marcos Vinícius Dias']
const cl: Clinic[] = ['Cirúrgica', 'Médica', 'Obstétrica', 'Médica', 'Obstétrica', 'Cirúrgica']
const tipos = ['Melhorada', 'Curado', 'Melhorada', 'Transferência']
export const initialPatients: Patient[] = nomes.map((nome, i) => {
  const internado = i % 4 === 1
  return {
    id: i + 1, nome,
    doc: `${String(100 + i * 37).slice(-3)}.${String(214 + i * 91).slice(-3)}.${String(358 + i * 53).slice(-3)}-${String(10 + i * 7).slice(-2)}`,
    municipio: municipiosInit[(i * 3) % 7], clinica: cl[i % 6],
    admissao: `2025-0${1 + (i % 6)}-${String(3 + i * 2).padStart(2, '0')}`,
    alta: internado ? '' : `2025-0${1 + (i % 6)}-${String(9 + i * 2).padStart(2, '0')}`,
    tipoAlta: internado ? '' : tipos[i % 4],
    status: internado ? 'Internado' : 'Alta',
    custo: 900 + ((i * 731) % 2400) + 0.16 * i,
  }
})
export const fmtDate = (d: string) => (d ? d.split('-').reverse().join('/') : '—')
