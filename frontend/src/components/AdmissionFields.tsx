import type { Admission, AdmissionInput, AdmissionStatus, Catalog, Clinic } from '../lib/api'
import { localToday } from '../lib/dashboard-charts'
import { formatMoney, parseMoney } from '../lib/format'
import { Field, Input, Select } from './ui'

export const admissionLabels = {
  'internacao.clinica_id': 'Clínica',
  'internacao.data_internacao': 'Data da internação',
  'internacao.status': 'Status',
  'internacao.data_alta': 'Data da alta',
  'internacao.tipo_alta': 'Tipo de alta',
  'internacao.solicitante': 'Solicitante',
  'internacao.data_avaliacao': 'Data da avaliação',
  'internacao.meio': 'Meio da solicitação',
  'internacao.prestador': 'Prestador',
  'internacao.carater': 'Caráter',
  'internacao.cid': 'CID',
  'internacao.custo_aih': 'Custo de AIH',
} as const

export type AdmissionDraft = {
  clinica_id: string
  data_internacao: string
  data_alta: string
  tipo_alta: string
  status: AdmissionStatus
  custo_aih: string
  solicitante: string
  data_avaliacao: string
  meio: string
  prestador: string
  carater: string
  cid: string
}

const detailFields = ['solicitante', 'meio', 'prestador', 'carater', 'cid'] as const
const dischargeTypes = ['Melhorada', 'Alta a pedido', 'Transferência', 'Óbito']
const admissionKinds = ['Urgência', 'Eletivo']
const requestChannels = ['Presencial', 'Telefone', 'Sistema']

export function makeDraft(admission?: Admission): AdmissionDraft {
  return {
    clinica_id: admission ? String(admission.clinica_id) : '',
    data_internacao: admission?.data_internacao.slice(0, 10) ?? localToday(),
    data_alta: admission?.data_alta?.slice(0, 10) ?? '',
    tipo_alta: admission?.tipo_alta ?? '',
    status: admission?.status ?? 'Internado',
    custo_aih: admission?.custo_aih?.replace('.', ',') ?? '',
    solicitante: admission?.solicitante ?? '',
    data_avaliacao: admission?.data_avaliacao?.slice(0, 10) ?? '',
    meio: admission?.meio ?? '',
    prestador: admission?.prestador ?? '',
    carater: admission?.carater ?? '',
    cid: admission?.cid ?? '',
  }
}

export function validateAdmission(draft: AdmissionDraft, registration: boolean) {
  const fields: Record<string, string> = {}
  const required = ['clinica_id', 'data_internacao', ...(registration ? detailFields : []), ...(draft.status === 'Alta' ? ['data_alta'] : [])] as Array<keyof AdmissionDraft>
  for (const field of required) if (!draft[field].trim()) fields['internacao.' + field] = 'Preencha este campo.'
  if (draft.status === 'Alta' && draft.data_alta && draft.data_alta < draft.data_internacao) {
    fields['internacao.data_alta'] = 'A alta deve ocorrer na data da internação ou depois.'
  }
  if (parseMoney(draft.custo_aih) === undefined) fields['internacao.custo_aih'] = 'Use um valor em reais com até duas casas decimais.'
  return fields
}

export function admissionValues(draft: AdmissionDraft) {
  return {
    clinica_id: Number(draft.clinica_id), data_internacao: draft.data_internacao, status: draft.status,
    data_alta: draft.status === 'Alta' ? draft.data_alta : null,
    tipo_alta: draft.status === 'Alta' ? draft.tipo_alta.trim() || null : null,
    custo_aih: parseMoney(draft.custo_aih) ?? null, data_avaliacao: draft.data_avaliacao || null,
    solicitante: draft.solicitante.trim(), prestador: draft.prestador.trim(), meio: draft.meio.trim(),
    carater: draft.carater.trim(), cid: draft.cid.trim(),
  } satisfies Omit<AdmissionInput, 'paciente_id'>
}

export function admissionErrorFields(fields: Record<string, string>) {
  return Object.fromEntries(Object.entries(fields).map(([field, error]) => [
    field.includes('.') ? field : 'internacao.' + field, error,
  ]))
}

export function AdmissionFields({ draft, onChange, clinics, catalog, errors, prefix, registration }: {
  draft: AdmissionDraft; onChange: (draft: AdmissionDraft) => void; clinics: Clinic[]; catalog: Catalog
  errors: Record<string, string>; prefix: string; registration: boolean
}) {
  function set<T extends keyof AdmissionDraft>(field: T, value: AdmissionDraft[T]) {
    onChange({ ...draft, [field]: value })
  }

  function description(field: keyof AdmissionDraft) {
    const key = ('internacao.' + field) as keyof typeof admissionLabels
    return { label: admissionLabels[key], id: prefix + key, error: errors[key] }
  }

  function textField(field: keyof AdmissionDraft, maxLength: number, ideas?: string[]) {
    const id = prefix + field + '-suggestions'
    return (
      <Field {...description(field)} required={registration && detailFields.some((item) => item === field)}>
        {(attributes) => <>
          <Input {...attributes} maxLength={maxLength} value={draft[field]} list={ideas?.length ? id : undefined}
            onChange={(event) => set(field, event.target.value)} />
          {ideas && ideas.length > 0 && <datalist id={id}>{ideas.map((idea) => <option key={idea} value={idea} />)}</datalist>}
        </>}
      </Field>
    )
  }

  const amount = parseMoney(draft.custo_aih)
  return (
    <div className="space-y-6">
      <section aria-label="Dados da internação" className="grid gap-4 sm:grid-cols-2">
        <Field {...description('clinica_id')} required>
          {(attributes) => <Select {...attributes} value={draft.clinica_id} onChange={(event) => set('clinica_id', event.target.value)}>
            <option value="">Selecione a clínica</option>
            {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.nome}</option>)}
          </Select>}
        </Field>
        <Field {...description('data_internacao')} required>
          {(attributes) => <Input {...attributes} type="date" value={draft.data_internacao}
            onChange={(event) => set('data_internacao', event.target.value)} />}
        </Field>
        {textField('solicitante', 120)}
        {textField('meio', 80, requestChannels)}
        {textField('prestador', 120, catalog.prestadores)}
        {textField('carater', 80, admissionKinds)}
        {textField('cid', 200, catalog.cids)}
        <Field {...description('data_avaliacao')}>
          {(attributes) => <Input {...attributes} type="date" value={draft.data_avaliacao}
            onChange={(event) => set('data_avaliacao', event.target.value)} />}
        </Field>
        <Field {...description('status')} required>
          {(attributes) => <Select {...attributes} value={draft.status} onChange={(event) => {
            const status = event.target.value as AdmissionStatus
            onChange(status === 'Alta' ? { ...draft, status } : { ...draft, status, data_alta: '', tipo_alta: '' })
          }}>
            <option>Internado</option><option>Alta</option>
          </Select>}
        </Field>
        {draft.status === 'Alta' && <>
          <Field {...description('data_alta')} required>
            {(attributes) => <Input {...attributes} type="date" value={draft.data_alta} min={draft.data_internacao}
              onChange={(event) => set('data_alta', event.target.value)} />}
          </Field>
          {textField('tipo_alta', 100, dischargeTypes)}
        </>}
      </section>

      <section aria-label="Custo da internação" className="rounded-lg border border-line bg-tint p-4">
        <div className="grid items-center gap-4 sm:grid-cols-[1fr_1fr]">
          <Field {...description('custo_aih')} hint="Informe o valor em reais quando estiver disponível.">
            {(attributes) => <Input {...attributes} value={draft.custo_aih} inputMode="decimal" placeholder="Ex. 1.250,50" maxLength={18}
              onChange={(event) => set('custo_aih', event.target.value)} />}
          </Field>
          <div aria-live="polite" className="min-w-0 text-sm">
            <p className="font-semibold">{amount ? formatMoney(amount) : 'Valor pendente'}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">O painel soma os valores de AIH informados, inclusive valores iguais a zero.</p>
          </div>
        </div>
      </section>
    </div>
  )
}
