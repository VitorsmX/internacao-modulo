import { FilterX } from 'lucide-react'
import type { AdmissionSummaryQuery, Clinic } from '../lib/api'
import { Button, Card, Field, Input, Select } from './ui'

export default function AdmissionFilters({ value, onChange, clinics, providers }: {
  value: AdmissionSummaryQuery; onChange: (value: AdmissionSummaryQuery) => void; clinics: Clinic[]; providers: string[]
}) {
  return (
    <Card className="p-4 sm:p-5">
      <div role="group" aria-label="Filtros de internação" className="grid grid-cols-2 items-end gap-x-3 gap-y-4 xl:grid-cols-[1fr_1fr_1.1fr_1.3fr_auto]">
        <Field label="Data inicial" id="filter-inicio">
          {(attributes) => <Input {...attributes} type="date" value={value.data_internacao_gte ?? ''}
            onChange={(event) => onChange({ ...value, data_internacao_gte: event.target.value || undefined })} />}
        </Field>
        <Field label="Data final" id="filter-fim">
          {(attributes) => <Input {...attributes} type="date" value={value.data_internacao_lte ?? ''}
            onChange={(event) => onChange({ ...value, data_internacao_lte: event.target.value || undefined })} />}
        </Field>
        <Field label="Clínica" id="filter-clinica">
          {(attributes) => <Select {...attributes} value={value.clinica_id ?? ''}
            onChange={(event) => onChange({ ...value, clinica_id: Number(event.target.value) || undefined })}>
            <option value="">Todas</option>
            {clinics.map(({ id, nome }) => <option key={id} value={id}>{nome}</option>)}
          </Select>}
        </Field>
        <Field label="Prestador" id="filter-prestador">
          {(attributes) => <Select {...attributes} value={value.prestador ?? ''}
            onChange={(event) => onChange({ ...value, prestador: event.target.value || undefined })}>
            <option value="">Todos</option>
            {providers.map((provider) => <option key={provider}>{provider}</option>)}
          </Select>}
        </Field>
        <Button variant="quiet" className="col-span-2 justify-self-start xl:col-span-1" onClick={() => onChange({})}>
          <FilterX size={17} aria-hidden="true" /> Limpar filtros
        </Button>
      </div>
    </Card>
  )
}
