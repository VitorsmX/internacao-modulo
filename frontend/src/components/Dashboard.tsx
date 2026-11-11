import { useState } from 'react'
import { Download } from 'lucide-react'
import { Card, Button, Input, Select, PageHeader, clinics, clinicStyle, brl, cx, type Clinic } from './ui'
import { prestadores } from './data'

const internados: Record<Clinic, number> = { Cirúrgica: 33, Médica: 12, Obstétrica: 22 }
const altas: Record<Clinic, number> = { Cirúrgica: 100, Médica: 75, Obstétrica: 214 }
const tempo: Record<Clinic, string> = { Cirúrgica: '14,8', Médica: '6,7', Obstétrica: '8,0' }
const custo: Record<Clinic, [number, number]> = { Cirúrgica: [1458.16, 98], Médica: [1338.29, 71], Obstétrica: [1844.91, 205] }
const cols = ['Bonito', 'Capanema', 'Capitão Poço', 'Castanhal', 'Salinópolis']
const tabela: Record<Clinic, number[]> = {
  Cirúrgica: [18420.5, 32110.8, 15980.2, 41200.0, 22310.9],
  Médica: [9870.4, 14320.1, 8110.7, 19540.3, 11230.0],
  Obstétrica: [27650.0, 38900.6, 21480.9, 52310.4, 30120.7],
}
const series: Record<Clinic, number[]> = {
  Cirúrgica: [3, 5, 4, 7, 6, 8, 5, 9, 7, 6],
  Médica: [2, 3, 2, 4, 3, 5, 4, 3, 6, 4],
  Obstétrica: [4, 6, 5, 8, 7, 6, 9, 8, 10, 7],
}
const dias = ['01/06', '02/06', '03/06', '04/06', '05/06', '06/06', '07/06', '08/06', '09/06', '10/06']

const Kpi = ({ c, value, sub }: { c: Clinic; value: string; sub?: string }) => (
  <div className={cx('rounded-xl border border-slate-200/80 border-l-4 bg-white p-6 shadow-sm', clinicStyle[c].border)}>
    <p className="text-sm font-medium text-slate-500">{c}</p>
    <p className="mt-2 text-4xl font-bold tracking-tight tabular-nums">{value}</p>
    {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
  </div>
)
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-3">
    <h2 className="text-base font-semibold text-slate-800">{title}</h2>
    {children}
  </section>
)

function Chart({ c }: { c: Clinic }) {
  const data = series[c], W = 320, H = 150, px = 28, py = 14
  const max = 12
  const pts = data.map((v, i) => [px + (i * (W - px - 8)) / (data.length - 1), H - py - (v / max) * (H - py * 2)] as const)
  const line = pts.map((p) => p.join(',')).join(' ')
  const area = `${px},${H - py} ${line} ${pts[pts.length - 1][0]},${H - py}`
  const s = clinicStyle[c].stroke
  return (
    <Card className="p-6">
      <div className="mb-3 flex items-center justify-between">
        <span className={cx('rounded-md px-2 py-0.5 text-xs font-medium', clinicStyle[c].badge)}>{c}</span>
        <span className="text-xs text-slate-500 tabular-nums">{data.reduce((a, b) => a + b, 0)} no período</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 14}`} className="w-full" role="img" aria-label={`Internações por dia – ${c}`}>
        <defs><linearGradient id={`g${c}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={s} stopOpacity=".2" /><stop offset="1" stopColor={s} stopOpacity="0" /></linearGradient></defs>
        {[0, 4, 8, 12].map((t) => {
          const y = H - py - (t / max) * (H - py * 2)
          return <g key={t}><line x1={px} x2={W - 8} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" /><text x={px - 6} y={y + 3} textAnchor="end" fontSize="8" fill="#94a3b8">{t}</text></g>
        })}
        <polygon points={area} fill={`url(#g${c})`} />
        <polyline points={line} fill="none" stroke={s} strokeWidth="2" strokeLinejoin="round" />
        {pts.map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="3" fill="#fff" stroke={s} strokeWidth="2"><title>{`${dias[i]}: ${data[i]}`}</title></circle>
            {i % 3 === 0 && <text x={x} y={H + 8} textAnchor="middle" fontSize="8" fill="#94a3b8">{dias[i]}</text>}
          </g>
        ))}
      </svg>
    </Card>
  )
}

export default function Dashboard() {
  const [ini, setIni] = useState('2025-01-01')
  const [fim, setFim] = useState('2025-06-30')
  const [prest, setPrest] = useState('')
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
  const colTotals = cols.map((_, i) => clinics.reduce((a, c) => a + tabela[c][i], 0))

  const exportCsv = () => {
    const rows = ['Clínica,Internados,Altas,Tempo médio,Custo médio AIH', ...clinics.map((c) => `${c},${internados[c]},${altas[c]},${tempo[c]},${custo[c][0]}`)]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }))
    a.download = 'painel.csv'
    a.click()
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Painel" subtitle="Indicadores consolidados das internações por clínica." />
      <Card className="flex flex-wrap items-end gap-4 p-6">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">Data inicial<Input type="date" value={ini} onChange={(e) => setIni(e.target.value)} className="w-40" /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">Data final<Input type="date" value={fim} onChange={(e) => setFim(e.target.value)} className="w-40" /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">Prestador<Select value={prest} onChange={(e) => setPrest(e.target.value)} options={prestadores} placeholder="Todos" className="w-52" /></label>
        <p className="mb-2 text-sm text-slate-500"><span className="font-semibold text-slate-900 tabular-nums">456</span> internação(ões) no período selecionado</p>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => { setIni(''); setFim(''); setPrest('') }}>Limpar</Button>
          <Button onClick={exportCsv}><Download size={16} />Exportar CSV</Button>
        </div>
      </Card>

      <Section title="Internados por Clínica">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{clinics.map((c) => <Kpi key={c} c={c} value={String(internados[c])} />)}</div>
      </Section>
      <Section title="Altas por Clínica">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{clinics.map((c) => <Kpi key={c} c={c} value={String(altas[c])} />)}</div>
      </Section>
      <Section title="Tempo Médio de Permanência (dias) por Clínica">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {clinics.map((c) => <Kpi key={c} c={c} value={tempo[c]} />)}
          <div className="rounded-xl border border-slate-200/80 border-l-4 border-l-red-500 bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Taxa de Óbito</p>
            <p className="mt-2 text-4xl font-bold tracking-tight tabular-nums">0,3%</p>
          </div>
        </div>
      </Section>
      <Section title="Internações por Dia — separado por Clínica">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">{clinics.map((c) => <Chart key={c} c={c} />)}</div>
      </Section>
      <Section title="Custo Médio da AIH por Clínica">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{clinics.map((c) => <Kpi key={c} c={c} value={brl(custo[c][0])} sub={`${custo[c][1]} AIH considerada(s)`} />)}</div>
      </Section>
      <Section title="Custo Total (AIH) por Município e Clínica">
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm tabular-nums">
            <thead className="bg-slate-50/80 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-6 py-3 text-left font-medium">Clínica</th>{cols.map((m) => <th key={m} className="px-4 py-3 text-right font-medium">{m}</th>)}<th className="px-6 py-3 text-right font-medium">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clinics.map((c) => (
                <tr key={c} className="hover:bg-slate-50/60">
                  <td className="px-6 py-3"><span className={cx('rounded-md px-2 py-0.5 text-xs font-medium', clinicStyle[c].badge)}>{c}</span></td>
                  {tabela[c].map((v, i) => <td key={i} className="px-4 py-3 text-right text-slate-700">{brl(v)}</td>)}
                  <td className="px-6 py-3 text-right font-semibold">{brl(tabela[c].reduce((a, b) => a + b, 0))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-sky-50/60 font-semibold text-sky-900">
              <tr><td className="px-6 py-3">Total</td>{colTotals.map((v, i) => <td key={i} className="px-4 py-3 text-right">{brl(v)}</td>)}<td className="px-6 py-3 text-right">{brl(sum(Object.fromEntries(colTotals.map((v, i) => [i, v]))))}</td></tr>
            </tfoot>
          </table>
        </Card>
      </Section>
    </div>
  )
}
