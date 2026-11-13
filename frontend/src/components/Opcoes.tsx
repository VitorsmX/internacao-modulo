import { useState } from 'react'
import { Search, Plus, Pencil, Trash2, Check, X } from 'lucide-react'
import { Card, Button, Input, PageHeader, cx } from './ui'

type Props = { municipios: string[]; cids: string[]; setMunicipios: (v: string[]) => void; setCids: (v: string[]) => void }

export default function Opcoes({ municipios, cids, setMunicipios, setCids }: Props) {
  const [tab, setTab] = useState<'mun' | 'cid'>('mun')
  const [q, setQ] = useState(''), [novo, setNovo] = useState('')
  const [edit, setEdit] = useState<number | null>(null), [draft, setDraft] = useState('')
  const list = tab === 'mun' ? municipios : cids
  const set = tab === 'mun' ? setMunicipios : setCids
  const label = tab === 'mun' ? 'município' : 'cid'
  const shown = list.map((v, i) => ({ v, i })).filter(({ v }) => v.toLowerCase().includes(q.toLowerCase()))

  const add = () => { const v = novo.trim(); if (v && !list.includes(v)) { set([...list, v]); setNovo('') } }
  const save = () => { const v = draft.trim(); if (v && edit !== null) set(list.map((x, i) => (i === edit ? v : x))); setEdit(null) }
  const switchTab = (t: 'mun' | 'cid') => { setTab(t); setQ(''); setEdit(null) }

  return (
    <div className="space-y-6">
      <PageHeader title="Opções" subtitle="Gerencie as tabelas auxiliares do sistema." />
      <p role="status" className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        As listas de municípios e CID são locais e não persistentes. Alterações ficam apenas nesta sessão e não são enviadas à API.
      </p>
      <div className="inline-flex rounded-lg bg-slate-100 p-1" role="tablist">
        {([['mun', `Municípios (${municipios.length})`], ['cid', `CIDs (${cids.length})`]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => switchTab(k)} className={cx('cursor-pointer rounded-md px-4 py-1.5 text-sm font-medium transition-colors', tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900')}>{l}</button>
        ))}
      </div>
      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-xs"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar ${label}...`} className="pl-9" /></div>
          <div className="ml-auto flex w-full gap-2 md:w-auto">
            <Input value={novo} onChange={(e) => setNovo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Nova opção..." className="md:w-64" />
            <Button onClick={add}><Plus size={16} />Adicionar</Button>
          </div>
        </div>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {shown.map(({ v, i }) => (
            <li key={v + i} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50/60">
              {edit === i ? <Input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEdit(null) }} /> : <span className="text-sm">{v}</span>}
              <div className="flex shrink-0 gap-1">
                {edit === i ? <>
                  <button aria-label="Salvar" onClick={save} className="cursor-pointer rounded-md p-2 text-emerald-600 hover:bg-emerald-50"><Check size={16} /></button>
                  <button aria-label="Cancelar" onClick={() => setEdit(null)} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-slate-100"><X size={16} /></button>
                </> : <>
                  <button aria-label={`Editar ${v}`} onClick={() => { setEdit(i); setDraft(v) }} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil size={16} /></button>
                  <button aria-label={`Excluir ${v}`} onClick={() => set(list.filter((_, j) => j !== i))} className="cursor-pointer rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                </>}
              </div>
            </li>
          ))}
          {!shown.length && <li className="px-4 py-10 text-center text-sm text-slate-500">Nenhuma opção encontrada.</li>}
        </ul>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
          <span className="tabular-nums">{shown.length} de {list.length} opções</span>
          <span>Alterações não são aplicadas a internações já registradas.</span>
        </div>
      </Card>
    </div>
  )
}
