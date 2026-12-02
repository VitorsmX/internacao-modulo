import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, Download, History as HistoryIcon, PencilLine, Plus, Search } from 'lucide-react'
import { ApiError, getAdmissionsCsv, listAdmissions, updateAdmission, updatePatient, type Admission, type AdmissionStatus, type AdmissionSummaryQuery, type Catalog, type Clinic, type IdentifiedPatient, type Paginated, type Patient, type PatientGender } from '../lib/api'
import { displayDate, errorMessage, formatCount, formatMoney, saveCsv } from '../lib/format'
import { AdmissionFields, admissionErrorFields, admissionLabels, admissionValues, makeDraft, validateAdmission } from './AdmissionFields'
import AdmissionFilters from './AdmissionFilters'
import { Badge, Button, Card, ErrorSummary, Feedback, Field, Input, Modal, PageHeader, Select, cx } from './ui'

const pageSize = 20
const admissionPrefix = 'editar-internacao-'
const genders: PatientGender[] = ['Feminino', 'Masculino', 'Outro', 'Não informado']

function Status({ value }: { value: AdmissionStatus }) {
  return <Badge tone={value === 'Internado' ? 'active' : 'success'}>{value}</Badge>
}

function Amount({ value }: { value: string | null }) {
  return value == null
    ? <Badge tone="warning">Pendente</Badge>
    : <span className="font-semibold tabular-nums">{formatMoney(value)}</span>
}

function EditAdmission({ admission, clinics, catalog, onClose, onSaved }: {
  admission: Admission; clinics: Clinic[]; catalog: Catalog; onClose: () => void; onSaved: () => void
}) {
  const [draft, setDraft] = useState(() => makeDraft(admission))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function save(event: FormEvent) {
    event.preventDefault()
    const fields = validateAdmission(draft, false)
    setErrors(fields)
    setMessage('')
    if (Object.keys(fields).length) {
      setMessage('Confira os campos indicados para continuar.')
      return
    }
    setSaving(true)
    try {
      const values = admissionValues(draft)
      await updateAdmission(admission.id, {
        ...values, solicitante: values.solicitante || null, prestador: values.prestador || null,
        meio: values.meio || null, carater: values.carater || null, cid: values.cid || null,
      })
      onSaved()
    } catch (error) {
      if (error instanceof ApiError) setErrors(admissionErrorFields(error.fields))
      setMessage(errorMessage(error))
    } finally { setSaving(false) }
  }

  return (
    <Modal title={'Editar internação #' + admission.id} onClose={() => { if (!saving) onClose() }}>
      <p className="mb-4 text-sm text-muted">{admission.paciente.nome} · {displayDate(admission.data_internacao)}</p>
      <form onSubmit={save} noValidate className="space-y-4">
        <ErrorSummary message={message} fields={errors} prefix={admissionPrefix} labels={admissionLabels} />
        <fieldset disabled={saving}>
          <AdmissionFields draft={draft} onChange={setDraft} clinics={clinics} catalog={catalog}
            errors={errors} prefix={admissionPrefix} registration={false} />
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">{saving ? 'Salvando…' : 'Salvar alterações'}</Button>
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}

function EditPatient({ patient, catalog, onClose, onSaved }: { patient: Patient; catalog: Catalog; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(patient.nome)
  const [document, setDocument] = useState('')
  const [municipality, setMunicipality] = useState(patient.municipio)
  const [birthDate, setBirthDate] = useState(patient.data_nascimento?.slice(0, 10) ?? '')
  const [gender, setGender] = useState<PatientGender | ''>(patient.genero ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await updatePatient(patient.id, {
        nome: name.trim(), municipio: municipality.trim(),
        cpf_cns: document.trim() || undefined, data_nascimento: birthDate || undefined, genero: gender || undefined,
      })
      onSaved()
    } catch (cause) { setError(errorMessage(cause)) }
    finally { setSaving(false) }
  }

  return (
    <Modal title="Editar cadastro do paciente" onClose={() => { if (!saving) onClose() }}>
      <form onSubmit={save} className="space-y-4">
        {error && <Feedback>{error}</Feedback>}
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          <Field id="patient-edit-name" label="Nome completo" required>
            {(attributes) => <Input {...attributes} maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />}
          </Field>
          <Field id="patient-edit-municipality" label="Município" required>
            {(attributes) => <Input {...attributes} maxLength={120} value={municipality} list="patient-edit-cities" onChange={(event) => setMunicipality(event.target.value)} />}
          </Field>
          <datalist id="patient-edit-cities">{catalog.municipios.map((city) => <option key={city} value={city} />)}</datalist>
          <Field id="patient-edit-document" label="Novo CPF ou CNS" hint="Deixe em branco para manter o documento atual.">
            {(attributes) => <Input {...attributes} maxLength={20} inputMode="numeric" value={document} onChange={(event) => setDocument(event.target.value)} />}
          </Field>
          <Field id="patient-edit-birth" label="Data de nascimento">
            {(attributes) => <Input {...attributes} type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} />}
          </Field>
          <Field id="patient-edit-gender" label="Gênero">
            {(attributes) => <Select {...attributes} value={gender} onChange={(event) => setGender(event.target.value as PatientGender)}>
              <option value="">Selecione</option>{genders.map((option) => <option key={option}>{option}</option>)}
            </Select>}
          </Field>
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">{saving ? 'Salvando…' : 'Salvar cadastro'}</Button>
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}

function PatientHistory({ patient, onClose, canWrite, onNew, onEditPatient }: {
  patient: Patient; onClose: () => void; canWrite: boolean; onNew: () => void; onEditPatient: () => void
}) {
  const [page, setPage] = useState(1)
  const [history, setHistory] = useState<Paginated<Admission> | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    listAdmissions({ paciente_id: patient.id, page, pageSize: 10 }).then(
      (value) => { if (active) setHistory(value) },
      (cause: unknown) => { if (active) setError(errorMessage(cause)) },
    )
    return () => { active = false }
  }, [patient.id, page, retry])

  return (
    <Modal title="Histórico de internações" onClose={onClose}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-bold">{patient.nome}</p>
          <p className="text-sm text-muted">{patient.municipio}</p>
        </div>
        {canWrite && <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onEditPatient}>Editar paciente</Button>
          <Button onClick={onNew}><Plus size={17} aria-hidden="true" /> Nova internação</Button>
        </div>}
      </div>
      {error && <div className="mt-4"><Feedback action={<Button variant="outline" onClick={() => { setError(''); setRetry((value) => value + 1) }}>Tentar novamente</Button>}>{error}</Feedback></div>}
      {!history && !error && <p role="status" className="mt-4 text-sm text-muted">Carregando histórico…</p>}
      {history && <div className="mt-4">
        {history.data.length === 0 ? <p className="text-sm text-muted">Nenhuma internação registrada.</p>
          : <ul className="divide-y divide-line rounded-lg border border-line">
            {history.data.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div><p className="font-semibold">{item.clinica.nome}</p><p className="text-sm text-muted">{displayDate(item.data_internacao)} · #{item.id}</p></div>
              <div className="flex items-center gap-2 text-sm"><Status value={item.status} /><Amount value={item.custo_aih} /></div>
            </li>)}
          </ul>}
        {history.pagination.totalPages > 1 && <Paginator pager={history.pagination} onPage={(next) => { setHistory(null); setPage(next) }} />}
      </div>}
    </Modal>
  )
}

function Paginator({ pager, onPage }: { pager: Paginated<Admission>['pagination']; onPage: (page: number) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm text-muted sm:px-4">
      <span>Página {pager.page} de {Math.max(1, pager.totalPages)}</span>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => onPage(pager.page - 1)} disabled={pager.page <= 1}>
          <ChevronLeft size={17} aria-hidden="true" /> Anterior
        </Button>
        <Button variant="outline" onClick={() => onPage(pager.page + 1)} disabled={pager.page >= pager.totalPages}>
          Próxima <ChevronRight size={17} aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

export default function Pacientes({ filters, onFilters, clinics, catalog, canWrite, onlyPending, onPendingChange, onNew, onAdmissionFor, onSaved }: {
  filters: AdmissionSummaryQuery; onFilters: (filters: AdmissionSummaryQuery) => void
  clinics: Clinic[]; catalog: Catalog; canWrite: boolean; onlyPending: boolean
  onPendingChange: (value: boolean) => void; onNew: () => void
  onAdmissionFor: (patient: IdentifiedPatient) => void; onSaved: () => void
}) {
  const [search, setSearch] = useState('')
  const [submittedSearch, setSubmittedSearch] = useState('')
  const [status, setStatus] = useState<AdmissionStatus | ''>('')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listing, setListing] = useState<Paginated<Admission> | null>(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [exporting, setExporting] = useState(false)
  const [edit, setEdit] = useState<Admission | null>(null)
  const [history, setHistory] = useState<Patient | null>(null)
  const [patientEdit, setPatientEdit] = useState<Patient | null>(null)
  const query = useMemo(() => ({ ...filters, search: submittedSearch, status: status || undefined, custo_pendente: onlyPending || undefined }),
    [filters, submittedSearch, status, onlyPending])
  const reversed = Boolean(filters.data_internacao_gte && filters.data_internacao_lte && filters.data_internacao_gte > filters.data_internacao_lte)

  useEffect(() => {
    const timer = window.setTimeout(() => { setSubmittedSearch(search.trim()); setPage(1) }, 250)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    if (reversed) return
    let active = true
    setLoading(true)
    setLoadError('')
    listAdmissions({ ...query, page, pageSize }).then(
      (value) => {
        if (!active) return
        if (value.pagination.totalPages > 0 && value.pagination.totalPages < page) setPage(value.pagination.totalPages)
        else { setListing(value); setLoading(false) }
      },
      (cause: unknown) => { if (active) { setLoadError(errorMessage(cause)); setLoading(false) } },
    )
    return () => { active = false }
  }, [query, page, reversed, retry])

  async function exportListing() {
    setActionError('')
    setExporting(true)
    try { saveCsv(await getAdmissionsCsv(query), 'internacoes.csv') }
    catch (cause) { setActionError(errorMessage(cause)) }
    finally { setExporting(false) }
  }

  function afterSave(message: string) {
    setEdit(null)
    setPatientEdit(null)
    setNotice(message)
    onSaved()
    setRetry((value) => value + 1)
  }

  function actionsFor(admission: Admission) {
    return (
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="quiet" className="px-2.5" onClick={() => setHistory(admission.paciente)} aria-label={'Histórico de ' + admission.paciente.nome}>
          <HistoryIcon size={17} aria-hidden="true" /><span>Histórico</span>
        </Button>
        {canWrite && <Button variant="quiet" className="px-2.5" onClick={() => setEdit(admission)} aria-label={'Editar internação #' + admission.id}>
          <PencilLine size={16} aria-hidden="true" /><span>Editar</span>
        </Button>}
      </div>
    )
  }

  const rows = listing?.data ?? []
  return (
    <div className="space-y-5">
      <PageHeader title="Internações" subtitle="Consulte o histórico dos pacientes e atualize os valores de AIH."
        actions={canWrite && <Button onClick={onNew}><Plus size={18} aria-hidden="true" /> Nova internação</Button>} />
      <AdmissionFilters value={filters} onChange={(value) => { setPage(1); onFilters(value) }} clinics={clinics} providers={catalog.prestadores} />
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <Field id="admission-search" label="Buscar paciente" className="min-w-0 basis-full sm:flex-1">
            {(attributes) => <div className="relative">
              <Search size={18} aria-hidden="true" className="absolute top-3 left-3 text-muted" />
              <Input {...attributes} value={search} className="pl-9" placeholder="Nome ou CPF/CNS" maxLength={120}
                onChange={(event) => setSearch(event.target.value)} />
            </div>}
          </Field>
          <Field id="admission-status" label="Status" className="min-w-32">
            {(attributes) => <Select {...attributes} value={status} onChange={(event) => { setStatus(event.target.value as AdmissionStatus | ''); setPage(1) }}>
              <option value="">Todos</option><option>Internado</option><option>Alta</option>
            </Select>}
          </Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded px-2 text-sm font-semibold">
            <input type="checkbox" checked={onlyPending} onChange={(event) => { onPendingChange(event.target.checked); setPage(1) }}
              className="size-4 accent-brand" /> Somente sem custo
          </label>
          {canWrite && <Button variant="outline" onClick={exportListing} disabled={exporting || loading || reversed || search.trim() !== submittedSearch}>
            <Download size={17} aria-hidden="true" />{exporting ? 'Exportando…' : 'Exportar internações'}
          </Button>}
        </div>
      </Card>

      {notice && <Feedback kind="success">{notice}</Feedback>}
      {actionError && <Feedback>{actionError}</Feedback>}
      {reversed && <Feedback>A data inicial deve ser anterior ou igual à data final.</Feedback>}
      {!reversed && loadError && <Feedback action={<Button variant="outline" onClick={() => setRetry((value) => value + 1)}>Tentar novamente</Button>}>{loadError}</Feedback>}
      {!reversed && !loadError && <Card>
        <div className="border-b border-line px-4 py-3 text-sm text-muted" role="status">
          {loading ? 'Carregando internações…' : formatCount(listing?.pagination.total ?? 0) + ' internações no recorte'}
        </div>
        {!loading && (rows.length === 0 ? <p className="p-5 text-sm text-muted">Nenhuma internação corresponde aos filtros.</p> : <>
          <ul className="divide-y divide-line xl:hidden">
            {rows.map((admission) => <li className="space-y-3 p-4" key={admission.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-bold">{admission.paciente.nome}</p>
                  <p className="mt-0.5 text-sm text-muted">{admission.clinica.nome} · {displayDate(admission.data_internacao)}</p>
                </div>
                <Status value={admission.status} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1 text-sm">
                  <p className="text-xs text-muted">Custo de AIH</p><Amount value={admission.custo_aih} />
                </div>
                {actionsFor(admission)}
              </div>
            </li>)}
          </ul>
          <div className="hidden overflow-x-auto xl:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-tint text-muted">
                <tr>{['Paciente', 'Clínica / município', 'Internação', 'Status', 'Custo de AIH', 'Ações'].map((label, index) =>
                  <th key={label} scope="col" className={cx('px-4 py-3 font-semibold', index === 4 && 'text-right')}>{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((admission) => <tr className="hover:bg-tint/40" key={admission.id}>
                  <th scope="row" className="px-4 py-3 font-semibold">
                    <span className="block">{admission.paciente.nome}</span>
                    <span className="mt-0.5 block text-xs font-normal text-muted">#{admission.id}</span>
                  </th>
                  <td className="px-4 py-3">
                    <span className="block">{admission.clinica.nome}</span>
                    <span className="mt-0.5 block text-xs text-muted">{admission.municipio_atendimento ?? admission.paciente.municipio}</span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{displayDate(admission.data_internacao)}
                    {admission.data_alta && <span className="mt-0.5 block text-xs text-muted">Alta {displayDate(admission.data_alta)}</span>}
                  </td>
                  <td className="px-4 py-3"><Status value={admission.status} /></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap"><Amount value={admission.custo_aih} /></td>
                  <td className="px-3 py-2">{actionsFor(admission)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
          {listing && <div className="border-t border-line"><Paginator pager={listing.pagination} onPage={setPage} /></div>}
        </>)}
      </Card>}

      {edit && <EditAdmission admission={edit} clinics={clinics} catalog={catalog} onClose={() => setEdit(null)}
        onSaved={() => afterSave('Internação atualizada.')} />}
      {history && <PatientHistory patient={history} canWrite={canWrite} onClose={() => setHistory(null)}
        onNew={() => onAdmissionFor(history)} onEditPatient={() => { setPatientEdit(history); setHistory(null) }} />}
      {patientEdit && <EditPatient patient={patientEdit} catalog={catalog} onClose={() => setPatientEdit(null)}
        onSaved={() => afterSave('Cadastro do paciente atualizado.')} />}
    </div>
  )
}
