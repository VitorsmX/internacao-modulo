import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { ApiError, getAdmissionSummary, getDailyAdmissions, listClinics, type AdmissionSummary, type Clinic, type DailyAdmissions } from '../lib/api'
import { chartPeriod, fillChartDays, localToday } from '../lib/dashboard-charts'
import { Button, Card, Input, PageHeader, clinicStyle } from './ui'

const selectClass = 'h-9 w-44 cursor-pointer rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-xs focus:border-sky-500 focus:outline-none focus:ring-3 focus:ring-sky-500/15'

function errorText(error: unknown) {
  if (error instanceof ApiError) return `HTTP ${error.status}: ${error.message}`
  return error instanceof Error ? error.message : 'Erro inesperado.'
}

function csvCell(value: string | number) {
  const text = String(value)
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadSummary(summary: AdmissionSummary) {
  const rows = [
    ['Clínica', 'Internados', 'Altas', 'Total'],
    ...summary.data.map((clinic) => [
      clinic.clinica_nome,
      clinic.internado,
      clinic.alta,
      clinic.internado + clinic.alta,
    ]),
    ['Total', summary.internado, summary.alta, summary.total],
  ]
  const csv = rows.map((row) => row.map(csvCell).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'painel.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function Metric({ label, value }: { label: string; value: number | null }) {
  return (
    <Card>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-4xl font-bold tracking-tight tabular-nums">{value ?? '—'}</p>
    </Card>
  )
}

function DailyChart({ clinic, start, end }: { clinic: DailyAdmissions['data'][number]; start: string; end: string }) {
  const days = fillChartDays(start, end, clinic.dias)
  const width = 320, height = 150, left = 32, bottom = 132
  const max = Math.max(1, ...days.map((day) => day.total))
  const points = days.map((day, index) => ({
    ...day,
    x: days.length === 1 ? (left + width - 10) / 2 : left + index * (width - left - 10) / (days.length - 1),
    y: bottom - day.total / max * 110,
  }))
  const color = clinicStyle[clinic.clinica_nome as keyof typeof clinicStyle]?.stroke ?? '#0284c7'
  return (
    <Card>
      <h3 className="font-semibold text-slate-800">{clinic.clinica_nome}</h3>
      <p className="mt-1 text-xs text-slate-500">{days.reduce((sum, day) => sum + day.total, 0)} internações no período</p>
      <svg viewBox={`0 0 ${width} ${height + 20}`} className="mt-3 w-full" role="img" aria-label={`Internações por dia - ${clinic.clinica_nome}`}>
        <line x1={left} x2={width - 10} y1={bottom} y2={bottom} stroke="#cbd5e1" />
        <text x={left - 6} y={bottom + 3} textAnchor="end" fontSize="9" fill="#64748b">0</text>
        <text x={left - 6} y={25} textAnchor="end" fontSize="9" fill="#64748b">{max}</text>
        <polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke={color} strokeWidth="2" />
        {points.map((point) => <circle key={point.data} cx={point.x} cy={point.y} r="3" fill="white" stroke={color} strokeWidth="2"><title>{`${point.data.split('-').reverse().join('/')}: ${point.total}`}</title></circle>)}
        <text x={left} y={height + 5} fontSize="9" fill="#64748b">{start.split('-').reverse().join('/')}</text>
        {start !== end && <text x={width - 10} y={height + 5} textAnchor="end" fontSize="9" fill="#64748b">{end.split('-').reverse().join('/')}</text>}
      </svg>
    </Card>
  )
}

export default function Dashboard() {
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [clinicId, setClinicId] = useState('')
  const [clinics, setClinics] = useState<Clinic[]>([])
  const [clinicError, setClinicError] = useState('')
  const [summary, setSummary] = useState<AdmissionSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [daily, setDaily] = useState<DailyAdmissions | null>(null)
  const [dailyLoading, setDailyLoading] = useState(false)
  const [dailyError, setDailyError] = useState('')
  const [dailyKey, setDailyKey] = useState('')
  const period = chartPeriod(startDate, endDate, localToday())
  const chartStart = period.start
  const chartEnd = period.end
  const chartKey = JSON.stringify([chartStart, chartEnd, clinicId, reload])
  const currentDaily = dailyKey === chartKey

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
    setSummary(null)
    getAdmissionSummary({
      clinica_id: clinicId ? Number(clinicId) : undefined,
      data_internacao_gte: startDate || undefined,
      data_internacao_lte: endDate || undefined,
    })
      .then((result) => {
        if (active) setSummary(result)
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
  }, [startDate, endDate, clinicId, reload])

  useEffect(() => {
    let active = true
    setDailyKey(chartKey)
    setDaily(null)
    setDailyError('')
    if (!chartStart || !chartEnd) {
      setDailyLoading(false)
      return () => { active = false }
    }
    setDailyLoading(true)
    getDailyAdmissions({
      clinica_id: clinicId ? Number(clinicId) : undefined,
      data_internacao_gte: chartStart,
      data_internacao_lte: chartEnd,
    })
      .then((result) => { if (active) setDaily(result) })
      .catch((cause: unknown) => { if (active) setDailyError(errorText(cause)) })
      .finally(() => { if (active) setDailyLoading(false) })
    return () => { active = false }
  }, [chartStart, chartEnd, clinicId, reload, chartKey])

  function resetFilters() {
    setStartDate('')
    setEndDate('')
    setClinicId('')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Painel" subtitle="Indicadores das internações registradas por clínica." />
      <Card className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
          Data inicial
          <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="w-40" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
          Data final
          <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="w-40" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
          Clínica
          <select value={clinicId} onChange={(event) => setClinicId(event.target.value)} className={selectClass} disabled={!clinics.length}>
            <option value="">Todas</option>
            {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.nome}</option>)}
          </select>
        </label>
        <Button variant="ghost" onClick={resetFilters}>Limpar filtros</Button>
        <Button className="ml-auto" onClick={() => summary && downloadSummary(summary)} disabled={loading || !summary}>
          <Download size={16} />Exportar CSV
        </Button>
      </Card>
      {clinicError && <p role="status" className="text-sm text-amber-700">Não foi possível carregar clínicas para filtrar. {clinicError}</p>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>Não foi possível carregar o resumo. {error}</span>
          <Button variant="outline" onClick={() => setReload((value) => value + 1)}>Tentar novamente</Button>
        </div>
      )}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-800">Resumo das internações</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Metric label="Total de internações" value={summary?.total ?? null} />
          <Metric label="Internados" value={summary?.internado ?? null} />
          <Metric label="Altas" value={summary?.alta ?? null} />
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-800">Internações por dia e clínica</h2>
        {period.error === 'too-long' && <p role="status" className="text-sm text-amber-700">Selecione um período de até 366 dias para os gráficos.</p>}
        {period.error === 'reversed' && <p role="alert" className="text-sm text-red-700">A data inicial não pode ser posterior à data final.</p>}
        {!period.error && (!currentDaily || dailyLoading) && <p role="status" className="text-sm text-slate-500">Carregando gráficos…</p>}
        {!period.error && currentDaily && dailyError && <div role="alert" className="text-sm text-red-700">Não foi possível carregar os gráficos. {dailyError} <Button variant="outline" onClick={() => setReload((value) => value + 1)}>Tentar novamente</Button></div>}
        {!period.error && currentDaily && !dailyLoading && !dailyError && daily && daily.data.length === 0 && <p className="text-sm text-slate-500">Nenhuma clínica encontrada para os gráficos.</p>}
        {!period.error && currentDaily && !dailyLoading && !dailyError && daily && chartStart && chartEnd && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            {daily.data.map((clinic) => <DailyChart key={clinic.clinica_id} clinic={clinic} start={chartStart} end={chartEnd} />)}
          </div>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-800">Internações por clínica</h2>
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm tabular-nums">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Clínica</th>
                <th className="px-4 py-3 text-right font-medium">Internados</th>
                <th className="px-4 py-3 text-right font-medium">Altas</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary?.data.map((clinic) => (
                <tr key={clinic.clinica_id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-medium">{clinic.clinica_nome}</td>
                  <td className="px-4 py-3 text-right">{clinic.internado}</td>
                  <td className="px-4 py-3 text-right">{clinic.alta}</td>
                  <td className="px-4 py-3 text-right font-semibold">{clinic.internado + clinic.alta}</td>
                </tr>
              ))}
              {!loading && !error && !summary?.data.length && (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">Nenhuma clínica encontrada para os filtros selecionados.</td></tr>
              )}
              {loading && (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500" role="status">Carregando resumo…</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      </section>
    </div>
  )
}
