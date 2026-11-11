import { useMemo, useState } from 'react'
import { Search, Download, Pencil, Trash2 } from 'lucide-react'
import { Card, Button, Input, Select, Badge, PageHeader, clinics, clinicStyle, brl, cx } from './ui'
import { fmtDate, type Patient } from './data'

const th = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500'

export default function Pacientes({ patients, onDelete, onUpdate }: { patients: Patient[]; onDelete: (id: number) => void; onUpdate: (p: Patient) => void }) {
  const [q, setQ] = useState(''), [ini, setIni] = useState(''), [fim, setFim] = useState(''), [cl, setCl] = useState('')
  const [editing, setEditing] = useState<number | null>(null), [draft, setDraft] = useState('')
  const rows = useMemo(() => patients.filter((p) =>
    (!q || (p.nome + p.doc).toLowerCase().includes(q.toLowerCase())) && (!cl || p.clinica === cl) && (!ini || p.admissao >= ini) && (!fim || p.admissao <= fim)), [patients, q, cl, ini, fim])
  const total = rows.reduce((a, p) => a + p.custo, 0)

  const exportSih = () => {
    const csv = ['Nome;CPF/CNS;Município;Clínica;Internação;Alta;Status;Custo AIH', ...rows.map((p) => [p.nome, p.doc, p.municipio, p.clinica, p.admissao, p.alta, p.status, p.custo.toFixed(2)].join(';'))].join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'sih.csv'; a.click()
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Lista de Pacientes" subtitle="Acompanhe, edite e exporte as internações registradas." />
      <Card className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">Internação de<Input type="date" value={ini} onChange={(e) => setIni(e.target.value)} className="w-40" /></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">até<Input type="date" value={fim} onChange={(e) => setFim(e.target.value)} className="w-40" /></label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">Clínica<Select value={cl} onChange={(e) => setCl(e.target.value)} options={clinics} placeholder="Todas" className="w-44" /></label>
          <Button variant="ghost" onClick={() => { setIni(''); setFim(''); setCl(''); setQ('') }}>Limpar filtros</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <div className="relative w-full max-w-xs"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar paciente..." className="pl-9" /></div>
          <Badge className="bg-slate-100 px-3 py-1.5 text-slate-700">Total Pacientes: <b className="ml-1 tabular-nums">{rows.length}</b></Badge>
          <Badge className="bg-sky-50 px-3 py-1.5 text-sky-700">Total AIH: <b className="ml-1 tabular-nums">{brl(total)}</b></Badge>
          <Button className="ml-auto" onClick={exportSih}><Download size={16} />Exportar (SIH)</Button>
        </div>
      </Card>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80"><tr>
            {['Nome', 'CPF/CNS', 'Município', 'Clínica', 'Data Internação', 'Data Alta', 'Tipo Alta', 'Status'].map((h) => <th key={h} className={th}>{h}</th>)}<th className={cx(th, 'text-right')}>Ações</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-medium">
                  {editing === p.id ? <Input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { onUpdate({ ...p, nome: draft }); setEditing(null) } if (e.key === 'Escape') setEditing(null) }} onBlur={() => { if (draft.trim()) onUpdate({ ...p, nome: draft }); setEditing(null) }} /> : p.nome}
                </td>
                <td className="px-4 py-3 text-slate-600 tabular-nums">{p.doc}</td>
                <td className="px-4 py-3 text-slate-600">{p.municipio}</td>
                <td className="px-4 py-3"><Badge className={clinicStyle[p.clinica].badge}>{p.clinica}</Badge></td>
                <td className="px-4 py-3 text-slate-600 tabular-nums">{fmtDate(p.admissao)}</td>
                <td className="px-4 py-3 text-slate-600 tabular-nums">{fmtDate(p.alta)}</td>
                <td className="px-4 py-3">{p.tipoAlta ? <Badge className="bg-emerald-50 text-emerald-700">{p.tipoAlta}</Badge> : <span className="text-slate-400">—</span>}</td>
                <td className="px-4 py-3"><Badge className={p.status === 'Alta' ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}>{p.status}</Badge></td>
                <td className="px-4 py-3"><div className="flex justify-end gap-1">
                  <button aria-label={`Editar ${p.nome}`} onClick={() => { setEditing(p.id); setDraft(p.nome) }} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil size={16} /></button>
                  <button aria-label={`Excluir ${p.nome}`} onClick={() => onDelete(p.id)} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                </div></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">Nenhum paciente encontrado.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
