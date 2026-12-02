import { useEffect, useState } from 'react'
import { Activity, ArrowRight, CalendarDays, CircleDollarSign, ClipboardList, Download, Plus } from 'lucide-react'
import { getAdmissionSummary, getDailyAdmissions, getSummaryCsv, type AdmissionSummary, type AdmissionSummaryQuery, type Clinic, type DailyAdmissions } from '../lib/api'
import { chartPeriod, fillChartDays } from '../lib/dashboard-charts'
import { displayDate, errorMessage, formatCount, formatDecimal, formatMoney, formatPercent, saveCsv } from '../lib/format'
import AdmissionFilters from './AdmissionFilters'
import { Badge, Button, Card, Feedback, PageHeader, cx } from './ui'

type Report = { filters: AdmissionSummaryQuery; value?: AdmissionSummary; error?: string }
const chartColors = ['var(--color-chart-main)', 'var(--color-chart-green)', 'var(--color-chart-plum)']

function Metric({ label, value, detail, primary = false }: {
  label: string; value: string; detail: string; primary?: boolean
}) {
  return (
    <div className={cx('flex min-h-36 min-w-0 flex-col justify-between gap-3 rounded-xl border p-5 shadow-panel',
      primary ? 'border-navy bg-navy text-white' : 'border-line bg-surface')}>
      <div className="flex items-center justify-between gap-2">
        <p className={cx('text-sm font-semibold', primary ? 'text-navy-text' : 'text-muted')}>{label}</p>
        {primary && <CircleDollarSign size={22} className="shrink-0 text-navy-text" aria-hidden="true" />}
      </div>
      <p className="break-words text-2xl font-bold tracking-tight tabular-nums lg:text-[1.65rem] 2xl:text-3xl">{value}</p>
      <p className={cx('text-xs leading-relaxed', primary ? 'text-navy-text' : 'text-muted')}>{detail}</p>
    </div>
  )
}

function DailyChart({ clinic, start, end, max, tone }: {
  clinic: DailyAdmissions['data'][number]; start: string; end: string; max: number; tone: string
}) {
  const days = fillChartDays(start, end, clinic.dias)
  const total = clinic.dias.reduce((sum, day) => sum + day.total, 0)
  const points = days.flatMap((day, index) => {
    const x = days.length === 1 ? 150 : 8 + index * 284 / (days.length - 1)
    return [x.toFixed(1) + ',' + (78 - day.total * 60 / max).toFixed(1)]
  })
  return (
    <div className="min-w-0 rounded-lg border border-line px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="truncate text-sm font-semibold" title={clinic.clinica_nome}>{clinic.clinica_nome}</h3>
        <span className="text-xl font-bold tabular-nums">{formatCount(total)}</span>
      </div>
      <svg viewBox="0 0 300 86" className="mt-1 max-h-28 w-full overflow-visible" role="img"
        aria-label={clinic.clinica_nome + ', ' + formatCount(total) + ' internações entre ' + displayDate(start) + ' e ' + displayDate(end)}>
        {[18, 48, 78].map((y) => <line key={y} x1="8" x2="292" y1={y} y2={y} stroke="var(--color-line)" />)}
        {days.length === 1
          ? <circle cx={150} cy={78 - total * 60 / max} r="3" fill={tone} />
          : <polyline points={points.join(' ')} fill="none" stroke={tone} strokeWidth="1.7" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div aria-hidden="true" className="flex justify-between text-[0.7rem] text-muted">
        <span>{displayDate(start)}</span><span>{start !== end ? displayDate(end) : ''}</span>
      </div>
      {clinic.dias.length > 0 && <details className="mt-2 text-xs">
        <summary className="w-fit cursor-pointer rounded py-1 font-semibold text-brand">Dados por dia</summary>
        <dl className="mt-2 grid max-h-36 gap-x-3 gap-y-2 overflow-y-auto pr-2 [grid-template-columns:1fr_auto]">
          {clinic.dias.map((day) => <div key={day.data} className="contents">
            <dt className="text-muted">{displayDate(day.data)}</dt><dd className="text-right font-semibold">{formatCount(day.total)}</dd>
          </div>)}
        </dl>
      </details>}
    </div>
  )
}

export default function Dashboard({ filters, onFilters, clinics, providers, canWrite, onNew, onPending }: {
  filters: AdmissionSummaryQuery; onFilters: (filters: AdmissionSummaryQuery) => void
  clinics: Clinic[]; providers: string[]; canWrite: boolean; onNew: () => void; onPending: () => void
}) {
  const [report, setReport] = useState<Report | null>(null)
  const [daily, setDaily] = useState<{ key: string; value?: DailyAdmissions; error?: string } | null>(null)
  const [retry, setRetry] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const reversed = Boolean(filters.data_internacao_gte && filters.data_internacao_lte && filters.data_internacao_gte > filters.data_internacao_lte)
  const current = report?.filters === filters ? report : null
  const summary = current?.value
  const start = summary?.periodo.inicio ?? ''
  const end = summary?.periodo.fim ?? ''
  const period = start && end ? chartPeriod(start, end, end) : null
  const chartStart = period?.start
  const chartEnd = period?.end
  const chartKey = JSON.stringify([chartStart, chartEnd, filters.clinica_id, filters.prestador, retry])
  const currentChart = daily?.key === chartKey ? daily : null

  useEffect(() => {
    if (reversed) return
    let active = true
    getAdmissionSummary(filters).then(
      (value) => { if (active) setReport({ filters, value }) },
      (error: unknown) => { if (active) setReport({ filters, error: errorMessage(error) }) },
    )
    return () => { active = false }
  }, [filters, reversed, retry])

  useEffect(() => {
    if (!chartStart || !chartEnd) return
    let active = true
    getDailyAdmissions({ ...filters, data_internacao_gte: chartStart, data_internacao_lte: chartEnd }).then(
      (value) => { if (active) setDaily({ key: chartKey, value }) },
      (error: unknown) => { if (active) setDaily({ key: chartKey, error: errorMessage(error) }) },
    )
    return () => { active = false }
  }, [chartStart, chartEnd, chartKey, filters])

  function refresh() {
    setReport(null)
    setRetry((value) => value + 1)
  }

  async function exportReport() {
    setExportError('')
    setExporting(true)
    try { saveCsv(await getSummaryCsv(filters), 'custos-internacao.csv') }
    catch (error) { setExportError(errorMessage(error)) }
    finally { setExporting(false) }
  }

  const pending = summary ? summary.total - summary.custos_aih_considerados : 0
  const chartMax = Math.max(1, ...(currentChart?.value?.data.flatMap(({ dias }) => dias.map((day) => day.total)) ?? []))
  const filteredClinics = summary?.data.filter((clinic) => !filters.clinica_id || clinic.clinica_id === filters.clinica_id) ?? []

  return (
    <div className="space-y-5 md:space-y-6">
      <PageHeader title="Painel de custos" subtitle="Acompanhe os valores de AIH informados e as internações do período."
        actions={canWrite && <Button onClick={onNew}><Plus size={18} aria-hidden="true" /> Nova internação</Button>} />
      <AdmissionFilters value={filters} onChange={onFilters} clinics={clinics} providers={providers} />
      {reversed && <Feedback>A data inicial deve ser anterior ou igual à data final.</Feedback>}
      {!reversed && !current && <Feedback kind="note">Carregando indicadores…</Feedback>}
      {!reversed && current?.error && <Feedback action={<Button variant="outline" onClick={refresh}>Tentar novamente</Button>}>{current.error}</Feedback>}
      {exportError && <Feedback>{exportError}</Feedback>}

      {summary && !reversed && <>
        <section aria-labelledby="cost-summary" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="cost-summary" className="text-lg font-bold">Resumo do período</h2>
              <p className="mt-0.5 flex items-center gap-2 text-sm text-muted">
                <CalendarDays size={16} aria-hidden="true" />
                {start && end ? displayDate(start) + ' a ' + displayDate(end) : 'Todo o histórico'}
              </p>
            </div>
            <Button variant="outline" onClick={exportReport} disabled={exporting}>
              <Download size={17} aria-hidden="true" />{exporting ? 'Exportando…' : 'Exportar relatório'}
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr_1fr]">
            <Metric primary label="Custo total de AIH" value={formatMoney(summary.custo_aih_total)}
              detail={summary.custo_aih_total === null ? 'Nenhum valor informado no período' : 'Soma dos valores informados'} />
            <Metric label="Custo médio de AIH" value={formatMoney(summary.custo_aih_medio)} detail="Por internação com valor informado" />
            <Metric label="Cobertura dos custos" value={summary.total ? formatPercent(summary.custos_aih_considerados / summary.total) : '—'}
              detail={formatCount(summary.custos_aih_considerados) + ' de ' + formatCount(summary.total) + ' com custo informado'} />
            <Metric label="Internações" value={formatCount(summary.total)}
              detail={formatCount(summary.internado) + (summary.internado === 1 ? ' internado' : ' internados') + ' · ' +
                formatCount(summary.alta) + (summary.alta === 1 ? ' alta' : ' altas')} />
          </div>
          {pending > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-4 py-2.5">
            <p className="flex items-center gap-2 text-sm"><Badge tone="warning">{formatCount(pending)} {pending === 1 ? 'pendente' : 'pendentes'}</Badge> Internações sem valor de AIH</p>
            <Button variant="quiet" onClick={onPending}>Consultar pendências <ArrowRight size={16} aria-hidden="true" /></Button>
          </div>}
        </section>

        <Card className="p-4 sm:p-5">
          <section aria-labelledby="clinic-activity">
            <div className="mb-4 flex items-center gap-2">
              <Activity size={19} className="text-brand" aria-hidden="true" />
              <h2 id="clinic-activity" className="text-lg font-bold">Internações por clínica</h2>
            </div>
            {period?.error === 'too-long' && <p className="text-sm text-muted">Selecione até 366 dias para ver a série diária. O resumo considera todo o recorte atual.</p>}
            {summary.total === 0 && <p className="text-sm text-muted">Nenhuma internação no período selecionado.</p>}
            {summary.total > 0 && chartStart && chartEnd && !currentChart && <p role="status" className="text-sm text-muted">Carregando série diária…</p>}
            {currentChart?.error && <Feedback action={<Button variant="outline" onClick={refresh}>Tentar novamente</Button>}>{currentChart.error}</Feedback>}
            {chartStart && chartEnd && currentChart?.value && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {currentChart.value.data.map((clinic, i) => <DailyChart key={clinic.clinica_id} clinic={clinic}
                start={chartStart} end={chartEnd} max={chartMax} tone={chartColors[i % chartColors.length]} />)}
            </div>}
            {filteredClinics.length > 0 && <div className="mt-4 overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Resumo por clínica">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="bg-tint text-muted">
                  <tr>{['Clínica', 'Internações', 'Permanência média', 'Com custo', 'AIH média'].map((label, index) =>
                    <th key={label} scope="col" className={cx('px-3 py-2.5 font-semibold', index ? 'text-right' : 'text-left')}>{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredClinics.map((clinic) => <tr key={clinic.clinica_id}>
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold">{clinic.clinica_nome}</th>
                    <td className="px-3 py-2.5 text-right">{formatCount(clinic.internado + clinic.alta)}</td>
                    <td className="px-3 py-2.5 text-right">{clinic.permanencia_media_dias == null ? '—' : formatDecimal(clinic.permanencia_media_dias) + ' dias'}</td>
                    <td className="px-3 py-2.5 text-right">{formatCount(clinic.custos_aih_considerados)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">{formatMoney(clinic.custo_aih_medio)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>}
          </section>
        </Card>

        <Card className="p-4 sm:p-5">
          <section aria-labelledby="municipal-costs">
            <div className="mb-4 flex items-center gap-2">
              <ClipboardList size={19} className="text-brand" aria-hidden="true" />
              <h2 id="municipal-costs" className="text-lg font-bold">Custos por município e clínica</h2>
            </div>
            {summary.custo_por_municipio_clinica.length === 0 ? <p className="text-sm text-muted">Nenhum registro para os filtros selecionados.</p>
              : <div className="max-h-[36rem] overflow-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Custos por município e clínica">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead className="sticky top-0 bg-tint text-muted">
                    <tr>{['Município da internação', 'Clínica', 'Internações', 'Com custo', 'AIH total'].map((label, index) =>
                      <th key={label} scope="col" className={cx('px-3 py-2.5 font-semibold', index > 1 ? 'text-right' : 'text-left')}>{label}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {summary.custo_por_municipio_clinica.map((group) => <tr key={group.municipio + ':' + group.clinica_id}>
                      <th scope="row" className="px-3 py-2.5 text-left font-semibold">{group.municipio}</th>
                      <td className="px-3 py-2.5">{group.clinica_nome}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCount(group.internacoes)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCount(group.custos_aih_considerados)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{group.custo_aih_total === null ? <span className="text-muted">Pendente</span> : formatMoney(group.custo_aih_total)}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>}
          </section>
        </Card>
      </>}
    </div>
  )
}
