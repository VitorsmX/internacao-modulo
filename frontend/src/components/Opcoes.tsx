import { useState, type FormEvent } from 'react'
import { Building2, MapPin, Plus, Search, Stethoscope } from 'lucide-react'
import { createClinic, type Catalog, type Clinic } from '../lib/api'
import { errorMessage, formatCount } from '../lib/format'
import { Badge, Button, Card, Feedback, Field, Input, PageHeader, cx } from './ui'

const sections = [
  { id: 'clinicas', label: 'Clínicas', icon: Building2 },
  { id: 'municipios', label: 'Municípios', icon: MapPin },
  { id: 'cids', label: 'CIDs', icon: Stethoscope },
  { id: 'prestadores', label: 'Prestadores', icon: Building2 },
] as const

export default function Opcoes({ clinics, catalog, isAdmin, onChange }: {
  clinics: Clinic[]; catalog: Catalog; isAdmin: boolean; onChange: () => void
}) {
  const [section, setSection] = useState<(typeof sections)[number]['id']>('clinicas')
  const [search, setSearch] = useState('')
  const [clinic, setClinic] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const values = section === 'clinicas' ? clinics.map(({ nome }) => nome) : catalog[section]
  const matches = values.filter((value) => value.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')))

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!clinic.trim()) return
    setError('')
    setSaved(false)
    setSaving(true)
    try {
      await createClinic(clinic.trim())
      setClinic('')
      setSaved(true)
      onChange()
    } catch (cause) { setError(errorMessage(cause)) }
    finally { setSaving(false) }
  }

  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader title="Cadastros auxiliares" subtitle="Consulte as clínicas e os valores de referência utilizados nas internações." />
      <div role="group" aria-label="Tipos de cadastro" className="flex flex-wrap gap-2">
        {sections.map(({ id, label, icon: Icon }) => (
          <Button key={id} variant={id === section ? 'primary' : 'outline'} aria-pressed={id === section}
            onClick={() => { setSection(id); setSearch(''); setSaved(false); setError('') }}>
            <Icon size={17} aria-hidden="true" />{label}
          </Button>
        ))}
      </div>
      {section !== 'clinicas' && <Feedback kind="note">A lista vem dos registros da base e é atualizada ao salvar pacientes e internações.</Feedback>}
      {saved && <Feedback kind="success">Clínica adicionada.</Feedback>}
      {error && <Feedback>{error}</Feedback>}
      <Card className="p-4 sm:p-5">
        <div className={cx('grid gap-5', section === 'clinicas' && isAdmin && 'sm:grid-cols-2')}>
          <Field id="options-search" label="Buscar na lista">
            {(attributes) => <div className="relative">
              <Search size={18} aria-hidden="true" className="absolute top-3 left-3 text-muted" />
              <Input {...attributes} value={search} className="pl-9" onChange={(event) => setSearch(event.target.value)} />
            </div>}
          </Field>
          {section === 'clinicas' && isAdmin && <form onSubmit={add}>
            <Field id="options-new-clinic" label="Nova clínica">
              {(attributes) => <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                <Input {...attributes} value={clinic} maxLength={100} onChange={(event) => setClinic(event.target.value)} />
                <Button type="submit" disabled={saving || !clinic.trim()}><Plus size={17} aria-hidden="true" />{saving ? 'Adicionando…' : 'Adicionar'}</Button>
              </div>}
            </Field>
          </form>}
        </div>
        <div className="mt-5">
          <p role="status" className="mb-2 text-sm text-muted">{formatCount(matches.length)} itens</p>
          {!matches.length ? <p className="rounded-lg bg-tint px-4 py-3 text-sm text-muted">Nenhum item para a consulta atual.</p>
            : <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
              {matches.map((name) => <li key={name} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-semibold">{name}</span>
                {section === 'clinicas' && <Badge>{formatCount(clinics.find((item) => item.nome === name)?._count?.internacoes ?? 0)} internações</Badge>}
              </li>)}
            </ul>}
        </div>
      </Card>
    </div>
  )
}
