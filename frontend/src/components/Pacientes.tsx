import { useEffect, useState } from 'react'
import { Download, Pencil, Save, Search, X } from 'lucide-react'
import { ApiError, getAdmissionsCsv, listAdmissions, listClinics, updateAdmission, updatePatient, type Admission, type AdmissionStatus, type Clinic } from '../lib/api'
import { Card, Button, Input, Badge, Field, PageHeader, clinicStyle, cx } from './ui'

const th = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500'
const pageSize = 25
const selectClass = 'h-9 w-44 cursor-pointer rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-sky-500 focus:outline-none focus:ring-3 focus:ring-sky-500/15'

function displayDate(value: string | null) {
  return value ? value.slice(0, 10).split('-').reverse().join('/') : '—'
}

function errorText(error: unknown) {
  if (error instanceof ApiError) return `HTTP ${error.status}: ${error.message}`
  return error instanceof Error ? error.message : 'Erro inesperado.'
}

function downloadCsv(csv: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.href = url
  link.download = 'internacoes.csv'
  link.click()
  URL.revokeObjectURL(url)
}

export default function Pacientes() {
  const [search, setSearch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [clinicId, setClinicId] = useState('')
  const [clinics, setClinics] = useState<Clinic[]>([])
  const [clinicError, setClinicError] = useState('')
  const [admissions, setAdmissions] = useState<Admission[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [editingAdmissionId, setEditingAdmissionId] = useState<number | null>(null)
  const [draft, setDraft] = useState({ nome: '', cpf_cns: '', municipio: '' })
  const [savingPatient, setSavingPatient] = useState(false)
  const [editingAdmission, setEditingAdmission] = useState<Admission | null>(null)
  const [admissionDraft, setAdmissionDraft] = useState({
    clinica_id: '', data_internacao: '', status: 'Internado' as AdmissionStatus, data_alta: '', tipo_alta: '',
  })
  const [savingAdmission, setSavingAdmission] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    listClinics()
      .then((result) => {
        if (active) setClinics(result)
      })
      .catch((cause: unknown) => {
        if (active) setClinicError(errorText(cause))
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setAdmissions([])
    setTotal(0)
    listAdmissions({
      page,
      pageSize,
      search: search.trim() || undefined,
      clinica_id: clinicId ? Number(clinicId) : undefined,
      data_internacao_gte: startDate || undefined,
      data_internacao_lte: endDate || undefined,
    })
      .then((result) => {
        if (!active) return
        setAdmissions(result.data)
        setTotal(result.pagination.total)
        setTotalPages(result.pagination.totalPages)
      })
      .catch((cause: unknown) => {
        if (active) setError(errorText(cause))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [page, search, startDate, endDate, clinicId, reload])

  function resetFilters() {
    setSearch('')
    setStartDate('')
    setEndDate('')
    setClinicId('')
    setPage(1)
  }

  async function savePatient(patientId: number) {
    if (savingPatient) return
    const nome = draft.nome.trim()
    const cpf_cns = draft.cpf_cns.trim()
    const municipio = draft.municipio.trim()
    if (!nome || nome.length > 200) {
      setActionError('O nome deve ter de 1 a 200 caracteres.')
      return
    }
    if (!municipio || municipio.length > 120) {
      setActionError('O município deve ter de 1 a 120 caracteres.')
      return
    }
    if (!cpf_cns || cpf_cns.length > 20) {
      setActionError('Informe um CPF ou CNS válido.')
      return
    }
    setSavingPatient(true)
    setActionError('')
    try {
      const savedPatient = await updatePatient(patientId, { nome, cpf_cns, municipio })
      setAdmissions((current) =>
        current.map((admission) =>
          admission.paciente_id === patientId
            ? { ...admission, paciente: savedPatient }
            : admission,
        ),
      )
      setEditingAdmissionId(null)
      setReload((value) => value + 1)
    } catch (cause) {
      setActionError(`Não foi possível salvar os dados do paciente. ${errorText(cause)}`)
    } finally {
      setSavingPatient(false)
    }
  }

  async function exportCsv() {
    setExporting(true)
    setActionError('')
    try {
      const csv = await getAdmissionsCsv({
        search: search.trim() || undefined,
        clinica_id: clinicId ? Number(clinicId) : undefined,
        data_internacao_gte: startDate || undefined,
        data_internacao_lte: endDate || undefined,
      })
      downloadCsv(csv)
    } catch (cause) {
      setActionError(`Não foi possível exportar as internações. ${errorText(cause)}`)
    } finally {
      setExporting(false)
    }
  }

  function beginEdit(admission: Admission) {
    setEditingAdmission(null)
    setEditingAdmissionId(admission.id)
    setDraft({
      nome: admission.paciente.nome,
      cpf_cns: admission.paciente.cpf_cns,
      municipio: admission.paciente.municipio,
    })
    setActionError('')
  }

  function beginAdmissionEdit(admission: Admission) {
    setEditingAdmissionId(null)
    setEditingAdmission(admission)
    setAdmissionDraft({
      clinica_id: String(admission.clinica_id),
      data_internacao: admission.data_internacao.slice(0, 10),
      status: admission.status,
      data_alta: admission.data_alta?.slice(0, 10) ?? '',
      tipo_alta: admission.tipo_alta ?? '',
    })
    setActionError('')
  }

  async function saveAdmission() {
    if (!editingAdmission || savingAdmission) return
    const { clinica_id, data_internacao, status, data_alta, tipo_alta } = admissionDraft
    if (!clinica_id || !data_internacao) {
      setActionError('Selecione uma clínica e informe a data de internação.')
      return
    }
    if (status === 'Alta' && (!data_alta || data_alta < data_internacao)) {
      setActionError('Informe uma data de alta igual ou posterior à internação.')
      return
    }
    if (status === 'Alta' && tipo_alta.length > 100) {
      setActionError('O tipo de alta deve ter no máximo 100 caracteres.')
      return
    }
    setSavingAdmission(true)
    setActionError('')
    try {
      const saved = await updateAdmission(editingAdmission.id, {
        clinica_id: Number(clinica_id),
        data_internacao,
        status,
        data_alta: status === 'Alta' ? data_alta : null,
        tipo_alta: status === 'Alta' ? tipo_alta.trim() || null : null,
      })
      setAdmissions((current) => current.map((item) => item.id === saved.id ? saved : item))
      setEditingAdmission(null)
      setReload((value) => value + 1)
    } catch (cause) {
      setActionError(`Não foi possível salvar a internação. ${errorText(cause)}`)
    } finally {
      setSavingAdmission(false)
    }
  }

  function clinicBadge(name: string) {
    return clinicStyle[name as keyof typeof clinicStyle]?.badge ?? 'bg-slate-100 text-slate-700'
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Lista de Pacientes" subtitle="Acompanhe, edite e exporte as internações registradas." />
      <Card className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            Internação de
            <Input type="date" value={startDate} onChange={(event) => { setStartDate(event.target.value); setPage(1) }} className="w-40" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            até
            <Input type="date" value={endDate} onChange={(event) => { setEndDate(event.target.value); setPage(1) }} className="w-40" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            Clínica
            <select value={clinicId} onChange={(event) => { setClinicId(event.target.value); setPage(1) }} className={selectClass}>
              <option value="">Todas</option>
              {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.nome}</option>)}
            </select>
          </label>
          <Button variant="ghost" onClick={resetFilters}>Limpar filtros</Button>
        </div>
        {clinicError && <p role="status" className="text-sm text-amber-700">Não foi possível carregar clínicas para filtrar. {clinicError}</p>}
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <div className="relative w-full max-w-xs">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Buscar paciente..." className="pl-9" />
          </div>
          <Badge className="bg-slate-100 px-3 py-1.5 text-slate-700">
            Total de internações: <b className="ml-1 tabular-nums">{total}</b>
          </Badge>
          <Button className="ml-auto" onClick={() => void exportCsv()} disabled={exporting}>
            <Download size={16} />{exporting ? 'Exportando…' : 'Exportar (CSV)'}
          </Button>
        </div>
      </Card>
      {actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>Não foi possível carregar as internações. {error}</span>
          <Button variant="outline" onClick={() => setReload((value) => value + 1)}>Tentar novamente</Button>
        </div>
      )}
      {editingAdmission && (
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-800">Editar internação de {editingAdmission.paciente.nome}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="Clínica da internação" required>
              <select aria-label="Clínica da internação" value={admissionDraft.clinica_id} disabled={savingAdmission} onChange={(event) => setAdmissionDraft((current) => ({ ...current, clinica_id: event.target.value }))} className={selectClass}>
                <option value="">Selecione</option>
                {!clinics.some((clinic) => clinic.id === editingAdmission.clinica_id) && <option value={editingAdmission.clinica_id}>{editingAdmission.clinica.nome}</option>}
                {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.nome}</option>)}
              </select>
            </Field>
            <Field label="Data de internação" required>
              <Input aria-label="Data de internação" type="date" value={admissionDraft.data_internacao} disabled={savingAdmission} onChange={(event) => setAdmissionDraft((current) => ({ ...current, data_internacao: event.target.value }))} />
            </Field>
            <Field label="Status da internação" required>
              <select aria-label="Status da internação" value={admissionDraft.status} disabled={savingAdmission} onChange={(event) => setAdmissionDraft((current) => ({ ...current, status: event.target.value as AdmissionStatus }))} className={selectClass}>
                <option value="Internado">Internado</option>
                <option value="Alta">Alta</option>
              </select>
            </Field>
            {admissionDraft.status === 'Alta' && (
              <>
                <Field label="Data de alta" required>
                  <Input aria-label="Data de alta" type="date" value={admissionDraft.data_alta} disabled={savingAdmission} onChange={(event) => setAdmissionDraft((current) => ({ ...current, data_alta: event.target.value }))} />
                </Field>
                <Field label="Tipo de alta">
                  <Input aria-label="Tipo de alta" value={admissionDraft.tipo_alta} disabled={savingAdmission} onChange={(event) => setAdmissionDraft((current) => ({ ...current, tipo_alta: event.target.value }))} />
                </Field>
              </>
            )}
          </div>
          <div className="flex gap-2">
            <Button onClick={() => void saveAdmission()} disabled={savingAdmission}>{savingAdmission ? 'Salvando…' : 'Salvar internação'}</Button>
            <Button variant="outline" disabled={savingAdmission} onClick={() => { setEditingAdmission(null); setActionError('') }}>Cancelar internação</Button>
          </div>
        </Card>
      )}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80">
            <tr>
              {['Nome', 'CPF/CNS', 'Município', 'Clínica', 'Data Internação', 'Data Alta', 'Tipo Alta', 'Status'].map((heading) => <th key={heading} className={th}>{heading}</th>)}
              <th className={cx(th, 'text-right')}>Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {admissions.map((admission) => (
              <tr key={admission.id} className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-medium">
                  {editingAdmissionId === admission.id ? (
                    <Input
                      autoFocus
                      aria-label={`Nome de ${admission.paciente.nome}`}
                      value={draft.nome}
                      disabled={savingPatient}
                      onChange={(event) => setDraft((current) => ({ ...current, nome: event.target.value }))}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') void savePatient(admission.paciente_id)
                        if (event.key === 'Escape' && !savingPatient) setEditingAdmissionId(null)
                      }}
                    />
                  ) : admission.paciente.nome}
                </td>
                <td className="px-4 py-3 text-slate-600 tabular-nums">
                  {editingAdmissionId === admission.id ? (
                    <Input
                      aria-label={`CPF / CNS de ${admission.paciente.nome}`}
                      value={draft.cpf_cns}
                      disabled={savingPatient}
                      onChange={(event) => setDraft((current) => ({ ...current, cpf_cns: event.target.value }))}
                    />
                  ) : admission.paciente.cpf_cns}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {editingAdmissionId === admission.id ? (
                    <Input
                      aria-label={`Município de ${admission.paciente.nome}`}
                      value={draft.municipio}
                      disabled={savingPatient}
                      onChange={(event) => setDraft((current) => ({ ...current, municipio: event.target.value }))}
                    />
                  ) : admission.paciente.municipio}
                </td>
                <td className="px-4 py-3"><Badge className={clinicBadge(admission.clinica.nome)}>{admission.clinica.nome}</Badge></td>
                <td className="px-4 py-3 text-slate-600 tabular-nums">{displayDate(admission.data_internacao)}</td>
                <td className="px-4 py-3 text-slate-600 tabular-nums">{displayDate(admission.data_alta)}</td>
                <td className="px-4 py-3">{admission.tipo_alta ? <Badge className="bg-emerald-50 text-emerald-700">{admission.tipo_alta}</Badge> : <span className="text-slate-400">—</span>}</td>
                <td className="px-4 py-3"><Badge className={admission.status === 'Alta' ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}>{admission.status}</Badge></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    {editingAdmissionId === admission.id ? (
                      <>
                        <button aria-label={`Salvar dados de ${admission.paciente.nome}`} disabled={savingPatient} onClick={() => void savePatient(admission.paciente_id)} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed">
                          <Save size={16} />
                        </button>
                        <button aria-label="Cancelar edição" disabled={savingPatient} onClick={() => { setEditingAdmissionId(null); setActionError('') }} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                          <X size={16} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button aria-label={`Editar ${admission.paciente.nome}`} disabled={savingPatient || savingAdmission} onClick={() => beginEdit(admission)} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed">
                          <Pencil size={16} />
                        </button>
                        <button aria-label={`Editar internação ${admission.id} de ${admission.paciente.nome}`} disabled={savingPatient || savingAdmission} onClick={() => beginAdmissionEdit(admission)} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed">
                          <span className="text-xs font-medium">Internação</span>
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && !error && !admissions.length && (
              <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">Nenhuma internação encontrada.</td></tr>
            )}
            {loading && (
              <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500" role="status">Carregando internações…</td></tr>
            )}
          </tbody>
        </table>
      </Card>
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>Página {page} de {totalPages || 1}</span>
        <div className="flex gap-2">
          <Button variant="outline" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>Anterior</Button>
          <Button variant="outline" disabled={loading || page >= totalPages} onClick={() => setPage((value) => value + 1)}>Próxima</Button>
        </div>
      </div>
    </div>
  )
}
