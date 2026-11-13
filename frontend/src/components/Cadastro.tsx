import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { ApiError, createAdmission, listClinics, registerAdmission, type Admission, type AdmissionStatus, type Clinic, type ExistingPatientConflict } from '../lib/api'
import { Button, Card, Field, Input, PageHeader, Select } from './ui'
import type { Patient as LegacyPatient } from './data'

type Props = {
  municipios: string[]
  cids: string[]
  onSave: (patient: Omit<LegacyPatient, 'id'>) => void
}

function errorText(error: unknown) {
  if (error instanceof ApiError) return `HTTP ${error.status}: ${error.message}`
  return error instanceof Error ? error.message : 'Erro inesperado.'
}

function isPatientConflict(result: Admission | ExistingPatientConflict): result is ExistingPatientConflict {
  return 'error' in result && result.error === 'PATIENT_EXISTS'
}

export default function Cadastro(_legacyProps: Props) {
  const [clinics, setClinics] = useState<Clinic[]>([])
  const [clinicLoading, setClinicLoading] = useState(true)
  const [clinicError, setClinicError] = useState('')
  const [clinicReload, setClinicReload] = useState(0)
  const [name, setName] = useState('')
  const [cpfCns, setCpfCns] = useState('')
  const [municipality, setMunicipality] = useState('')
  const [clinicId, setClinicId] = useState('')
  const [admissionDate, setAdmissionDate] = useState('')
  const [status, setStatus] = useState<AdmissionStatus>('Internado')
  const [dischargeDate, setDischargeDate] = useState('')
  const [dischargeType, setDischargeType] = useState('')
  const [conflict, setConflict] = useState<ExistingPatientConflict | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savedAdmission, setSavedAdmission] = useState<Admission | null>(null)

  useEffect(() => {
    let active = true
    setClinicLoading(true)
    setClinicError('')
    listClinics()
      .then((result) => {
        if (!active) return
        setClinics(result)
        if (!result.length) setClinicError('Nenhuma clínica disponível. O cadastro está temporariamente desabilitado.')
      })
      .catch((cause: unknown) => {
        if (active) {
          setClinics([])
          setClinicError(`Não foi possível carregar clínicas. ${errorText(cause)}`)
        }
      })
      .finally(() => {
        if (active) setClinicLoading(false)
      })
    return () => {
      active = false
    }
  }, [clinicReload])

  function admissionInput() {
    return {
      clinica_id: Number(clinicId),
      data_internacao: admissionDate,
      data_alta: status === 'Alta' ? dischargeDate : null,
      tipo_alta: status === 'Alta' ? dischargeType.trim() || null : null,
      status,
    }
  }

  function clearForm() {
    setName('')
    setCpfCns('')
    setMunicipality('')
    setClinicId('')
    setAdmissionDate('')
    setStatus('Internado')
    setDischargeDate('')
    setDischargeType('')
    setConflict(null)
  }

  function completeAdmission(admission: Admission) {
    setSavedAdmission(admission)
    setNotice('')
    setError('')
    clearForm()
  }

  async function submitNewPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSavedAdmission(null)
    setSaving(true)
    try {
      const result = await registerAdmission({
        paciente: { nome: name.trim(), cpf_cns: cpfCns.trim(), municipio: municipality.trim() },
        internacao: admissionInput(),
      })
      if (isPatientConflict(result)) {
        setConflict(result)
        return
      }
      completeAdmission(result)
    } catch (cause) {
      setError(`Não foi possível registrar a internação. ${errorText(cause)}`)
    } finally {
      setSaving(false)
    }
  }

  async function useExistingPatient() {
    if (!conflict) return
    setError('')
    setNotice('')
    setSaving(true)
    try {
      const admission = await createAdmission({
        paciente_id: conflict.patient.id,
        ...admissionInput(),
      })
      completeAdmission(admission)
    } catch (cause) {
      setError(`Não foi possível registrar a internação. ${errorText(cause)}`)
    } finally {
      setSaving(false)
    }
  }

  function declineExistingPatient() {
    setConflict(null)
    setError('')
    setNotice('Nenhuma internação foi criada. Os dados preenchidos foram mantidos.')
  }

  function updateField<T>(setter: (value: T) => void, value: T) {
    setter(value)
    setSavedAdmission(null)
    setNotice('')
  }

  const fieldsDisabled = saving || Boolean(conflict)

  return (
    <div className="space-y-6">
      <PageHeader title="Nova Internação" subtitle="Preencha os dados persistidos do paciente e da internação." />
      {savedAdmission && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 size={16} />Internação #{savedAdmission.id} registrada para {savedAdmission.paciente.nome} na clínica {savedAdmission.clinica.nome}.
        </div>
      )}
      {notice && <p role="status" className="text-sm text-slate-600">{notice}</p>}
      {clinicError && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <span>{clinicError}</span>
          <Button variant="outline" onClick={() => setClinicReload((value) => value + 1)} disabled={clinicLoading}>Tentar novamente</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {conflict && (
        <div role="alertdialog" aria-labelledby="existing-patient-title" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <h2 id="existing-patient-title" className="font-semibold">Paciente já cadastrado</h2>
          <p>Já existe um paciente com esse CPF/CNS: <b>{conflict.patient.nome}</b>, município <b>{conflict.patient.municipio}</b>. Deseja registrar a internação usando esse cadastro? Os dados salvos serão preservados.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void useExistingPatient()} disabled={saving}>Usar paciente existente</Button>
            <Button variant="outline" onClick={declineExistingPatient} disabled={saving}>Não usar paciente existente</Button>
          </div>
        </div>
      )}
      <form onSubmit={submitNewPatient}>
        <Card className="space-y-6 p-6">
          <fieldset disabled={fieldsDisabled} className="space-y-6">
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-800">Dados do paciente</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Field label="Nome" required className="md:col-span-2">
                  <Input value={name} onChange={(event) => updateField(setName, event.target.value)} required maxLength={200} autoComplete="name" />
                </Field>
                <Field label="CPF / CNS" required>
                  <Input value={cpfCns} onChange={(event) => updateField(setCpfCns, event.target.value)} required maxLength={20} />
                </Field>
                <Field label="Município" required className="md:col-span-2">
                  <Input value={municipality} onChange={(event) => updateField(setMunicipality, event.target.value)} required maxLength={120} />
                </Field>
              </div>
            </section>
            <section className="space-y-4 border-t border-slate-100 pt-6">
              <h2 className="text-sm font-semibold text-slate-800">Dados da internação</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Field label="Clínica" required>
                  <select value={clinicId} onChange={(event) => updateField(setClinicId, event.target.value)} required className="h-9 w-full cursor-pointer rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-sky-500 focus:outline-none focus:ring-3 focus:ring-sky-500/15">
                    <option value="">Selecione</option>
                    {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.nome}</option>)}
                  </select>
                </Field>
                <Field label="Data de internação" required>
                  <Input type="date" value={admissionDate} onChange={(event) => updateField(setAdmissionDate, event.target.value)} required />
                </Field>
                <Field label="Status" required>
                  <Select value={status} onChange={(event) => {
                    const nextStatus = event.target.value as AdmissionStatus
                    updateField(setStatus, nextStatus)
                    if (nextStatus === 'Internado') {
                      setDischargeDate('')
                      setDischargeType('')
                    }
                  }} options={['Internado', 'Alta']} />
                </Field>
                {status === 'Alta' && (
                  <>
                    <Field label="Data de alta" required>
                      <Input type="date" value={dischargeDate} min={admissionDate || undefined} onChange={(event) => updateField(setDischargeDate, event.target.value)} required />
                    </Field>
                    <Field label="Tipo de alta">
                      <Input value={dischargeType} onChange={(event) => updateField(setDischargeType, event.target.value)} maxLength={100} />
                    </Field>
                  </>
                )}
              </div>
            </section>
          </fieldset>
          <div className="flex justify-end">
            <Button type="submit" className="h-10 px-6" disabled={clinicLoading || clinics.length === 0 || saving || Boolean(conflict)}>
              {saving ? 'Salvando…' : 'Registrar internação'}
            </Button>
          </div>
        </Card>
      </form>
    </div>
  )
}
