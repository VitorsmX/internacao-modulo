import { useEffect, useState, type FormEvent } from 'react'
import { Building2, ClipboardList, LayoutDashboard, LogOut, PlusCircle, SlidersHorizontal, UserRound } from 'lucide-react'
import Dashboard from './components/Dashboard'
import Cadastro from './components/Cadastro'
import Pacientes from './components/Pacientes'
import Opcoes from './components/Opcoes'
import { Button, Card, cx, Feedback, Field, Input } from './components/ui'
import { getCatalog, getSession, listClinics, signIn, signOut, type AdmissionSummaryQuery, type Catalog, type Clinic, type IdentifiedPatient, type Session } from './lib/api'
import { errorMessage } from './lib/format'

const nav = [
  { id: 'painel', label: 'Painel', icon: LayoutDashboard },
  { id: 'pacientes', label: 'Internações', icon: ClipboardList },
  { id: 'cadastro', label: 'Cadastro', icon: PlusCircle },
  { id: 'opcoes', label: 'Opções', icon: SlidersHorizontal },
] as const
type View = (typeof nav)[number]['id']
const emptyCatalog: Catalog = { municipios: [], cids: [], prestadores: [] }
const roleLabels = { consulta: 'Consulta', operador: 'Operador', administrador: 'Administrador' }

function Brand() {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand text-white">
        <Building2 size={20} aria-hidden="true" />
      </div>
      <span className="max-w-40 text-sm font-bold leading-tight">Controle de Internações</span>
    </div>
  )
}

function Login({ onLogin, expired }: { onLogin: (session: Session) => void; expired: boolean }) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setPending(true)
    try { onLogin(await signIn(name, password)) }
    catch (cause) { setError(errorMessage(cause)) }
    finally { setPending(false) }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-8">
      <Card className="w-full max-w-md space-y-5 p-6 sm:p-8">
        <Brand />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Entrar</h1>
          <p className="mt-1.5 text-sm text-muted">Use suas credenciais para acessar o módulo de internações.</p>
        </div>
        {expired && <Feedback kind="note">Sua sessão expirou. Entre novamente para continuar.</Feedback>}
        {error && <Feedback>{error}</Feedback>}
        <form onSubmit={submit} className="space-y-4">
          <fieldset disabled={pending} className="space-y-4">
            <Field id="login-name" label="Usuário" required>
              {(attributes) => <Input {...attributes} value={name} autoComplete="username" maxLength={80} onChange={(event) => setName(event.target.value)} />}
            </Field>
            <Field id="login-password" label="Senha" required>
              {(attributes) => <Input {...attributes} type="password" value={password} autoComplete="current-password" maxLength={256} onChange={(event) => setPassword(event.target.value)} />}
            </Field>
            <Button className="w-full" type="submit">{pending ? 'Entrando…' : 'Entrar'}</Button>
          </fieldset>
        </form>
      </Card>
    </main>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionError, setSessionError] = useState('')
  const [sessionRetry, setSessionRetry] = useState(0)
  const [expired, setExpired] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [view, setView] = useState<View>('painel')
  const [filters, setFilters] = useState<AdmissionSummaryQuery>({})
  const [onlyPending, setOnlyPending] = useState(false)
  const [existing, setExisting] = useState<IdentifiedPatient | null>(null)
  const [clinics, setClinics] = useState<Clinic[]>([])
  const [catalog, setCatalog] = useState<Catalog>(emptyCatalog)
  const [catalogError, setCatalogError] = useState('')
  const [catalogRevision, setCatalogRevision] = useState(0)
  const user = session?.user

  useEffect(() => {
    let active = true
    getSession().then(
      (value) => { if (active) setSession(value) },
      (cause: unknown) => { if (active) setSessionError(errorMessage(cause)) },
    )
    return () => { active = false }
  }, [sessionRetry])

  useEffect(() => {
    if (!user) return
    let active = true
    Promise.all([listClinics(), getCatalog()]).then(
      ([clinicValues, catalogValues]) => {
        if (active) { setClinics(clinicValues); setCatalog(catalogValues); setCatalogError('') }
      },
      (cause: unknown) => { if (active) setCatalogError(errorMessage(cause)) },
    )
    return () => { active = false }
  }, [user, catalogRevision])

  useEffect(() => {
    function expire() {
      setExpired(true)
      setSession((current) => current?.requiresLogin ? { ...current, user: null } : current)
      setExisting(null)
      setView('painel')
    }
    window.addEventListener('internacao-session-expired', expire)
    return () => window.removeEventListener('internacao-session-expired', expire)
  }, [])

  function navigate(next: View) {
    setView(next)
    window.scrollTo({ top: 0 })
  }
  function startAdmission(patient: IdentifiedPatient | null = null) {
    setExisting(patient)
    navigate('cadastro')
  }
  function showAdmissions(pending = false) {
    setOnlyPending(pending)
    navigate('pacientes')
  }
  function refreshCatalog() {
    setCatalogRevision((value) => value + 1)
  }

  async function endSession() {
    setLeaving(true)
    setSessionError('')
    try {
      await signOut()
      setSession((current) => current ? { ...current, user: null } : null)
      setClinics([])
      setCatalog(emptyCatalog)
      setFilters({})
      setOnlyPending(false)
      setExisting(null)
      setView('painel')
    } catch (cause) { setSessionError(errorMessage(cause)) }
    finally { setLeaving(false) }
  }

  if (!session) return (
    <main className="grid min-h-dvh place-items-center p-6">
      {sessionError ? <Feedback action={<Button onClick={() => { setSessionError(''); setSessionRetry((value) => value + 1) }}>Tentar novamente</Button>}>
        Não foi possível iniciar o módulo. {sessionError}
      </Feedback> : <p role="status" className="text-sm text-muted">Verificando acesso…</p>}
    </main>
  )
  if (!user) return <Login onLogin={(value) => { setSession(value); setExpired(false) }} expired={expired} />

  const canWrite = user.role !== 'consulta'
  const isAdmin = user.role === 'administrador'
  const items = nav.filter(({ id }) => canWrite || id !== 'cadastro')
  function navItems(mobile: boolean) {
    return items.map(({ id, label, icon: Icon }) => (
      <button key={id} aria-current={view === id ? 'page' : undefined} type="button"
        onClick={() => { if (id === 'cadastro' && view !== 'cadastro') setExisting(null); navigate(id) }}
        className={cx(
          'flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold whitespace-nowrap transition-colors sm:text-sm',
          !mobile && 'w-full justify-start gap-3 px-3',
          view === id ? 'bg-tint text-brand' : 'text-muted hover:bg-tint hover:text-ink',
        )}>
        <Icon size={18} aria-hidden="true" className={mobile ? 'hidden min-[440px]:block' : ''} />{label}
      </button>
    ))
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[225px_minmax(0,1fr)]">
      <a href="#main" className="absolute top-2 left-3 z-50 -translate-y-[180%] rounded-lg bg-brand px-4 py-2 text-white focus:translate-y-0">Ir para o conteúdo</a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-line bg-surface p-4 lg:flex">
        <div className="px-2 py-2"><Brand /></div>
        <nav aria-label="Navegação principal" className="space-y-1">{navItems(false)}</nav>
      </aside>
      <div className="min-w-0">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex min-h-16 max-w-[96rem] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:justify-end lg:px-8">
            <div className="lg:hidden"><Brand /></div>
            <div className="flex min-w-0 items-center gap-2">
              {session.requiresLogin && <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
                <UserRound size={17} className="text-brand" aria-hidden="true" />
                <span className="max-w-44 truncate font-semibold">{user.name}</span>
                <span className="rounded-full bg-tint px-2.5 py-1 text-xs font-semibold text-muted">{roleLabels[user.role]}</span>
              </div>}
              {session.requiresLogin && <Button variant="quiet" onClick={endSession} disabled={leaving}><LogOut size={17} aria-hidden="true" /> Sair</Button>}
            </div>
          </div>
          <nav aria-label="Navegação principal" className="flex flex-wrap justify-between gap-1 border-t border-line px-3 py-1.5 lg:hidden">{navItems(true)}</nav>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-[96rem] space-y-4 px-4 py-5 sm:px-6 md:py-7 lg:px-8">
          {sessionError && <Feedback>{sessionError}</Feedback>}
          {catalogError && <Feedback kind="note" action={<Button variant="outline" onClick={refreshCatalog}>Tentar novamente</Button>}>
            Não foi possível consultar os cadastros auxiliares. {catalogError}
          </Feedback>}
          {view === 'painel' && <Dashboard filters={filters} onFilters={setFilters} clinics={clinics} providers={catalog.prestadores}
            canWrite={canWrite} onNew={() => startAdmission()} onPending={() => showAdmissions(true)} />}
          {view === 'pacientes' && <Pacientes filters={filters} onFilters={setFilters} clinics={clinics} catalog={catalog} canWrite={canWrite}
            onlyPending={onlyPending} onPendingChange={setOnlyPending} onNew={() => startAdmission()} onAdmissionFor={startAdmission} onSaved={refreshCatalog} />}
          {view === 'cadastro' && canWrite && <Cadastro clinics={clinics} catalog={catalog} existing={existing}
            onAdmissions={() => showAdmissions()} onOptions={() => navigate('opcoes')} onSaved={refreshCatalog} />}
          {view === 'opcoes' && <Opcoes clinics={clinics} catalog={catalog} isAdmin={isAdmin} onChange={refreshCatalog} />}
        </main>
      </div>
    </div>
  )
}
