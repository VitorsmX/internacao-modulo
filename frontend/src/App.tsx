import { useState } from 'react'
import { Hospital, LayoutDashboard, FolderPlus, Users, SlidersHorizontal, LogOut } from 'lucide-react'
import Dashboard from './components/Dashboard'
import Cadastro from './components/Cadastro'
import Pacientes from './components/Pacientes'
import Opcoes from './components/Opcoes'
import { cidsInit, municipiosInit, initialPatients, type Patient } from './components/data'
import { cx } from './components/ui'

const nav = [
  { id: 'painel', label: 'Painel', icon: LayoutDashboard },
  { id: 'cadastro', label: 'Cadastro', icon: FolderPlus },
  { id: 'pacientes', label: 'Pacientes', icon: Users },
  { id: 'opcoes', label: 'Opções', icon: SlidersHorizontal },
] as const

export default function App() {
  const [view, setView] = useState<(typeof nav)[number]['id']>('painel')
  const [patients, setPatients] = useState<Patient[]>(initialPatients)
  const [municipios, setMunicipios] = useState(municipiosInit)
  const [cids, setCids] = useState(cidsInit)

  return (
    <div className="flex h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-4 md:flex">
        <div>
          <div className="mb-6 flex items-center gap-3 px-2 py-1">
            <div className="rounded-lg bg-sky-600 p-2 text-white"><Hospital size={20} /></div>
            <span className="font-semibold leading-tight text-slate-900">Controle de Internações</span>
          </div>
          <nav className="space-y-1">
            {nav.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setView(id)} aria-current={view === id ? 'page' : undefined}
                className={cx('flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors', view === id ? 'bg-sky-50 font-medium text-sky-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900')}>
                <Icon size={18} />{label}
              </button>
            ))}
          </nav>
        </div>
        <button className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-500 hover:text-red-600"><LogOut size={18} />Sair</button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white p-2 md:hidden">
          {nav.map(({ id, label }) => <button key={id} onClick={() => setView(id)} className={cx('rounded-md px-3 py-1.5 text-sm', view === id ? 'bg-sky-50 font-medium text-sky-700' : 'text-slate-600')}>{label}</button>)}
        </div>
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="mx-auto max-w-7xl">
            {view === 'painel' && <Dashboard />}
            {view === 'cadastro' && <Cadastro municipios={municipios} cids={cids} onSave={(p) => setPatients((l) => [{ ...p, id: Date.now() }, ...l])} />}
            {view === 'pacientes' && <Pacientes patients={patients} onDelete={(id) => setPatients((l) => l.filter((p) => p.id !== id))} onUpdate={(u) => setPatients((l) => l.map((p) => (p.id === u.id ? u : p)))} />}
            {view === 'opcoes' && <Opcoes municipios={municipios} cids={cids} setMunicipios={setMunicipios} setCids={setCids} />}
          </div>
        </main>
      </div>
    </div>
  )
}
