import { useState, type FormEvent } from 'react'
import { ArrowRight, Check, ClipboardList, Search, UserRound } from 'lucide-react'
import { ApiError, createAdmission, identifyPatient, registerAdmission, type Admission, type Catalog, type Clinic, type IdentifiedPatient, type PatientGender } from '../lib/api'
import { localToday } from '../lib/dashboard-charts'
import { errorMessage, formatMoney } from '../lib/format'
import { AdmissionFields, admissionErrorFields, admissionLabels, admissionValues, makeDraft, validateAdmission } from './AdmissionFields'
import { Badge, Button, Card, ErrorSummary, Feedback, Field, Input, Modal, PageHeader, Select } from './ui'

const patientLabels = {
  'paciente.cpf_cns': 'CPF ou CNS',
  'paciente.nome': 'Nome completo',
  'paciente.municipio': 'Município',
  'paciente.data_nascimento': 'Data de nascimento',
  'paciente.genero': 'Gênero',
} as const
const labels = { ...patientLabels, ...admissionLabels }
const genders: PatientGender[] = ['Feminino', 'Masculino', 'Outro', 'Não informado']
const initialPatient = { cpf_cns: '', nome: '', municipio: '', data_nascimento: '', genero: '' as PatientGender | '' }
const prefix = 'cadastro-'

export default function Cadastro({ clinics, catalog, existing, onAdmissions, onOptions, onSaved }: {
  clinics: Clinic[]; catalog: Catalog; existing: IdentifiedPatient | null
  onAdmissions: () => void; onOptions: () => void; onSaved: () => void
}) {
  const [patient, setPatient] = useState(initialPatient)
  const [selected, setSelected] = useState(existing)
  const [suggestion, setSuggestion] = useState<IdentifiedPatient | null>(null)
  const [draft, setDraft] = useState(makeDraft)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [lookup, setLookup] = useState('')
  const [looking, setLooking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<Admission | null>(null)

  function patientField(field: keyof typeof initialPatient) {
    const key = ('paciente.' + field) as keyof typeof patientLabels
    return { id: prefix + key, label: patientLabels[key], error: errors[key], required: true }
  }
  function setPatientField<T extends keyof typeof initialPatient>(key: T, value: typeof initialPatient[T]) {
    setPatient({ ...patient, [key]: value })
    if (key === 'cpf_cns') setLookup('')
  }

  async function findExisting() {
    if (!patient.cpf_cns.trim()) {
      setErrors({ 'paciente.cpf_cns': 'Informe o documento para buscar.' })
      setError('Preencha o CPF ou CNS.')
      return
    }
    setLooking(true)
    setLookup('')
    setError('')
    setErrors({})
    try { setSuggestion(await identifyPatient(patient.cpf_cns.trim())) }
    catch (cause) { setLookup(errorMessage(cause)) }
    finally { setLooking(false) }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const fields = validateAdmission(draft, true)
    if (!selected) {
      for (const [field, value] of Object.entries(patient)) {
        if (!value.trim()) fields['paciente.' + field] = 'Preencha este campo.'
      }
      if (patient.data_nascimento > localToday()) fields['paciente.data_nascimento'] = 'A data de nascimento deve ser hoje ou anterior.'
    }
    setErrors(fields)
    setError('')
    setSaved(null)
    if (Object.keys(fields).length) {
      setError('Confira os campos indicados para continuar.')
      return
    }

    setSaving(true)
    try {
      const values = admissionValues(draft)
      const result = selected
        ? await createAdmission({ ...values, paciente_id: selected.id })
        : await registerAdmission({
          paciente: {
            nome: patient.nome.trim(), cpf_cns: patient.cpf_cns.trim(), municipio: patient.municipio.trim(),
            data_nascimento: patient.data_nascimento, genero: patient.genero as PatientGender,
          },
          internacao: values,
        })
      if ('error' in result) {
        setSuggestion(result.patient)
        return
      }
      setSaved(result)
      setSelected(null)
      setPatient(initialPatient)
      setDraft(makeDraft())
      setLookup('')
      onSaved()
      window.scrollTo({ top: 0 })
    } catch (cause) {
      if (cause instanceof ApiError) {
        const mapped = selected ? admissionErrorFields(cause.fields) : cause.fields
        if (!selected && cause.message.includes('CPF/CNS')) mapped['paciente.cpf_cns'] = cause.message
        setErrors(mapped)
      }
      setError(errorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader title="Nova internação" subtitle="Vincule um paciente e registre a internação e o valor da AIH, quando disponível." />
      {saved && <Feedback kind="success" action={<Button variant="outline" onClick={onAdmissions}>Ver internações <ArrowRight size={16} aria-hidden="true" /></Button>}>
        <p className="flex items-center gap-2 font-semibold"><Check size={18} aria-hidden="true" /> Internação registrada</p>
        <p className="mt-1">{saved.clinica.nome} · {saved.custo_aih != null ? formatMoney(saved.custo_aih) : 'Custo pendente'}</p>
      </Feedback>}
      {!clinics.length && <Feedback kind="note" action={<Button variant="outline" onClick={onOptions}>Ver clínicas</Button>}>
        Cadastre uma clínica nas opções para registrar a primeira internação.
      </Feedback>}
      <form onSubmit={submit} noValidate className="space-y-4">
        <ErrorSummary message={error} fields={errors} prefix={prefix} labels={labels} />
        <fieldset disabled={saving || looking || Boolean(suggestion)} className="space-y-4">
          <Card className="p-4 sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><UserRound size={19} className="text-brand" aria-hidden="true" /> Paciente</h2>
            {selected ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tint px-4 py-3" role="status">
                <div><Badge tone="active">Paciente existente</Badge><p className="mt-1 font-bold">{selected.nome}</p><p className="text-sm text-muted">{selected.municipio}</p></div>
                <Button variant="outline" onClick={() => { setSelected(null); setPatient(initialPatient); setLookup('') }}>Trocar paciente</Button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field {...patientField('cpf_cns')} className="sm:col-span-2" hint="Já possui cadastro? Busque pelo documento para vincular o prontuário.">
                  {(attributes) => <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <Input {...attributes} className="sm:max-w-72" value={patient.cpf_cns} maxLength={20} inputMode="numeric"
                      onChange={(event) => setPatientField('cpf_cns', event.target.value)} />
                    <Button variant="outline" onClick={findExisting}><Search size={17} aria-hidden="true" />{looking ? 'Buscando…' : 'Buscar paciente'}</Button>
                  </div>}
                </Field>
                {lookup && <p role="status" className="text-sm text-muted sm:col-span-2">{lookup}</p>}
                <Field {...patientField('nome')}>
                  {(attributes) => <Input {...attributes} value={patient.nome} maxLength={200} onChange={(event) => setPatientField('nome', event.target.value)} />}
                </Field>
                <Field {...patientField('municipio')}>
                  {(attributes) => <Input {...attributes} value={patient.municipio} list="cadastro-municipios" maxLength={120} onChange={(event) => setPatientField('municipio', event.target.value)} />}
                </Field>
                <datalist id="cadastro-municipios">{catalog.municipios.map((name) => <option key={name} value={name} />)}</datalist>
                <Field {...patientField('data_nascimento')}>
                  {(attributes) => <Input {...attributes} type="date" value={patient.data_nascimento} max={localToday()} onChange={(event) => setPatientField('data_nascimento', event.target.value)} />}
                </Field>
                <Field {...patientField('genero')}>
                  {(attributes) => <Select {...attributes} value={patient.genero} onChange={(event) => setPatientField('genero', event.target.value as PatientGender)}>
                    <option value="">Selecione</option>{genders.map((gender) => <option key={gender}>{gender}</option>)}
                  </Select>}
                </Field>
              </div>
            )}
          </Card>
          <Card className="p-4 sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><ClipboardList size={19} className="text-brand" aria-hidden="true" /> Dados da internação</h2>
            <AdmissionFields draft={draft} onChange={setDraft} clinics={clinics} catalog={catalog}
              errors={errors} prefix={prefix} registration />
          </Card>
          <div className="flex justify-end">
            <Button type="submit" className="w-full sm:w-auto" disabled={saving || !clinics.length}>{saving ? 'Registrando…' : 'Registrar internação'}</Button>
          </div>
        </fieldset>
      </form>

      {suggestion && <Modal title="Paciente já cadastrado" onClose={() => setSuggestion(null)}>
        <p className="text-sm leading-relaxed">Vincular a nova internação a <strong>{suggestion.nome}</strong>, de {suggestion.municipio}?</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => setSuggestion(null)}>Voltar</Button>
          <Button onClick={() => { setSelected(suggestion); setSuggestion(null); setError(''); setErrors({}) }}>Usar este paciente</Button>
        </div>
      </Modal>}
    </div>
  )
}
