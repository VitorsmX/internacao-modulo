import { useState, type ReactNode } from 'react'
import { User, FileText, Stethoscope, CheckCircle2 } from 'lucide-react'
import { Card, Button, Input, Select, Field, PageHeader, clinics, type Clinic } from './ui'
import { prestadores, type Patient } from './data'

const Section = ({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) => (
  <fieldset className="border-t border-slate-100 py-6 first:border-0 first:pt-0">
    <legend className="sr-only">{title}</legend>
    <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800"><span className="rounded-md bg-sky-50 p-1.5 text-sky-700">{icon}</span>{title}</div>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">{children}</div>
  </fieldset>
)

const age = (d: string) => {
  if (!d) return ''
  const b = new Date(d), n = new Date()
  let a = n.getFullYear() - b.getFullYear()
  if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--
  return a >= 0 ? `${a} anos` : ''
}

export default function Cadastro({ municipios, cids, onSave }: { municipios: string[]; cids: string[]; onSave: (p: Omit<Patient, 'id'>) => void }) {
  const [ok, setOk] = useState(false)
  const [nasc, setNasc] = useState('')
  const [status, setStatus] = useState('Internado')
  const [cost, setCost] = useState('')

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const g = (k: string) => String(f.get(k) ?? '')
    onSave({
      nome: g('nome'), doc: g('doc'), municipio: g('municipio'), clinica: g('clinica') as Clinic,
      admissao: g('admissao'), alta: status === 'Alta' ? g('alta') : '', tipoAlta: status === 'Alta' ? 'Melhorada' : '',
      status: status as Patient['status'], custo: Number(cost.replace(/\./g, '').replace(',', '.')) || 0,
    })
    e.currentTarget.reset(); setNasc(''); setCost(''); setStatus('Internado'); setOk(true)
    setTimeout(() => setOk(false), 3500)
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Nova Internação" subtitle="Preencha os dados para registrar uma internação. Campos com * são obrigatórios." />
      {ok && <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"><CheckCircle2 size={16} />Internação registrada com sucesso. Veja em Pacientes.</div>}
      <form onSubmit={submit}>
        <Card className="p-6">
          <Section icon={<User size={16} />} title="Dados Pessoais">
            <Field label="Nome" required className="md:col-span-2"><Input name="nome" required placeholder="Nome completo" /></Field>
            <Field label="Data Nascimento" required><Input name="nasc" type="date" required value={nasc} onChange={(e) => setNasc(e.target.value)} /></Field>
            <Field label="Idade"><Input disabled readOnly value={age(nasc)} placeholder="Automático" /></Field>
            <Field label="CPF / CNS" required className="md:col-span-2"><Input name="doc" required placeholder="000.000.000-00" /></Field>
            <Field label="Gênero" required><Select name="genero" required options={['Feminino', 'Masculino', 'Outro']} placeholder="Selecione" /></Field>
          </Section>
          <Section icon={<FileText size={16} />} title="Dados da Solicitação">
            <Field label="Município" required><Select name="municipio" required options={municipios} placeholder="Selecione" /></Field>
            <Field label="Solicitante" required><Select name="solicitante" required options={['UBS', 'UPA', 'Hospital', 'SAMU']} placeholder="Selecione" /></Field>
            <Field label="Data Avaliação"><Input name="aval" type="date" /></Field>
            <Field label="Meio" required><Select name="meio" required options={['Telefone', 'E-mail', 'Sistema', 'Presencial']} placeholder="Selecione" /></Field>
          </Section>
          <Section icon={<Stethoscope size={16} />} title="Dados da Internação">
            <Field label="Data Admissão" required><Input name="admissao" type="date" required /></Field>
            <Field label="Prestador" required><Select name="prestador" required options={prestadores} placeholder="Selecione" /></Field>
            <Field label="Clínica" required><Select name="clinica" required options={clinics} placeholder="Selecione" /></Field>
            <Field label="Caráter" required><Select name="carater" required options={['Eletivo', 'Urgência']} placeholder="Selecione" /></Field>
            <Field label="CID" required className="md:col-span-2">
              <Input name="cid" required list="cids" placeholder="Digite para buscar o CID" />
              <datalist id="cids">{cids.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Status"><Select value={status} onChange={(e) => setStatus(e.target.value)} options={['Internado', 'Alta']} /></Field>
            <Field label="Data Alta"><Input name="alta" type="date" disabled={status !== 'Alta'} /></Field>
            <Field label="Custo AIH">
              <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">R$</span>
                <Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.,]/g, ''))} className="pl-9 tabular-nums" placeholder="0,00" /></div>
            </Field>
          </Section>
        </Card>
        <div className="mt-6 flex justify-end"><Button type="submit" className="h-10 px-6">Registrar Internação</Button></div>
      </form>
    </div>
  )
}
