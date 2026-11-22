import { ScrollText } from 'lucide-react'
import { useState } from 'react'

import { PageHeader } from '@/components/layout/PageHeader'
import {
  Badge,
  Button,
  Card,
  type Column,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  LoadingRegion,
  Select,
  Skeleton,
  useToast,
} from '@/components/ui'
import type { Tone } from '@/constants/status'
import { useAsync } from '@/hooks/useAsync'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import {
  type AuditAction,
  type AuditEntity,
  type AuditQuery,
  type AuditRecord,
  auditService,
} from '@/services/audit.service'
import { toErrorMessage } from '@/utils/errors'
import { formatDate, formatTime } from '@/utils/format'

const PAGE_SIZE = 25

const ACTION_TONE: Record<AuditAction, Tone> = {
  CREATE: 'success',
  READ: 'neutral',
  UPDATE: 'info',
  DELETE: 'danger',
}

const ACTION_OPTIONS = (['CREATE', 'READ', 'UPDATE', 'DELETE'] as const).map((value) => ({
  value,
  label: value,
}))

const ENTITY_OPTIONS = [
  { value: 'EVENT', label: 'Evento' },
  { value: 'ORDER', label: 'Pedido' },
  { value: 'TICKET', label: 'Ingresso' },
  { value: 'USER', label: 'Usuário' },
]

const COLUMNS: Column<AuditRecord>[] = [
  {
    id: 'timestamp',
    header: 'Horário',
    cell: (record) => (
      <div className="flex flex-col whitespace-nowrap">
        <span>{formatDate(record.timestamp)}</span>
        <span className="text-caption text-muted">{formatTime(record.timestamp)}</span>
      </div>
    ),
  },
  {
    id: 'action',
    header: 'Ação',
    cell: (record) => <Badge tone={ACTION_TONE[record.action]}>{record.action}</Badge>,
  },
  {
    id: 'entity',
    header: 'Entidade',
    cell: (record) => (
      <div className="flex min-w-40 flex-col">
        <span className="text-ink font-medium">{record.entity}</span>
        <span className="text-caption text-muted font-mono">{record.entityId}</span>
      </div>
    ),
  },
  {
    id: 'actor',
    header: 'Autor',
    cell: (record) => <span className="font-mono text-sm">{record.actorId}</span>,
  },
  { id: 'service', header: 'Serviço', cell: (record) => record.service },
  {
    id: 'data',
    header: 'Dados',
    cell: (record) =>
      record.data === undefined ? (
        <span className="text-muted">—</span>
      ) : (
        <details className="max-w-sm">
          <summary className="text-primary cursor-pointer text-sm">ver dados</summary>
          <pre className="text-caption mt-2 max-h-60 overflow-auto rounded bg-slate-50 p-2">
            {JSON.stringify(record.data, null, 2)}
          </pre>
        </details>
      ),
  },
]

export default function AdminAuditPage() {
  useDocumentTitle('Auditoria')
  const [entity, setEntity] = useState<AuditEntity | ''>('')
  const [action, setAction] = useState<AuditAction | ''>('')
  const [entityId, setEntityId] = useState('')
  const [actorId, setActorId] = useState('')
  const debouncedEntityId = useDebouncedValue(entityId.trim(), 400)
  const debouncedActorId = useDebouncedValue(actorId.trim(), 400)

  const query: AuditQuery = {
    entity: entity || undefined,
    action: action || undefined,
    entityId: entity && debouncedEntityId ? debouncedEntityId : undefined,
    actorId: debouncedActorId || undefined,
    limit: PAGE_SIZE,
  }
  const queryKey = JSON.stringify(query)

  // First page via useAsync; "Carregar mais" appends pages fetched with DynamoDB's cursor.
  const firstPage = useAsync(`audit:${queryKey}`, () => auditService.getAuditLogs(query))
  const [more, setMore] = useState<{ key: string; items: AuditRecord[]; cursor: string | null }>()
  const [loadingMore, setLoadingMore] = useState(false)
  const toast = useToast()

  const extra = more?.key === queryKey ? more : undefined
  const items = [...(firstPage.data?.items ?? []), ...(extra?.items ?? [])]
  const cursor = extra ? extra.cursor : (firstPage.data?.nextCursor ?? null)

  const loadMore = async () => {
    if (!cursor) return
    setLoadingMore(true)
    try {
      const page = await auditService.getAuditLogs({ ...query, cursor })
      setMore({
        key: queryKey,
        items: [...(extra?.items ?? []), ...page.items],
        cursor: page.nextCursor,
      })
    } catch (err) {
      toast.error('Não foi possível carregar mais registros.', toErrorMessage(err))
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Auditoria"
        description="Log de todas as ações de CRUD, armazenado no Amazon DynamoDB."
      />

      <Card className="overflow-visible">
        <div className="border-border grid gap-3 border-b p-4 md:grid-cols-2 xl:grid-cols-4">
          <Select
            aria-label="Filtrar por entidade"
            placeholder="Todas as entidades"
            value={entity}
            onChange={(event) => setEntity(event.target.value as AuditEntity | '')}
            options={ENTITY_OPTIONS}
          />
          <Input
            aria-label="ID da entidade"
            placeholder={
              entity ? 'ID da entidade (ex.: evt_...)' : 'Escolha a entidade para filtrar por ID'
            }
            disabled={!entity}
            value={entityId}
            onChange={(event) => setEntityId(event.target.value)}
          />
          <Input
            aria-label="ID do autor"
            placeholder="ID do autor (ex.: usr_admin)"
            value={actorId}
            onChange={(event) => setActorId(event.target.value)}
          />
          <Select
            aria-label="Filtrar por ação"
            placeholder="Todas as ações"
            value={action}
            onChange={(event) => setAction(event.target.value as AuditAction | '')}
            options={ACTION_OPTIONS}
          />
        </div>

        {firstPage.status === 'loading' && !firstPage.data && (
          <LoadingRegion label="Carregando auditoria" className="flex flex-col gap-3 p-4">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-12" />
            ))}
          </LoadingRegion>
        )}
        {firstPage.status === 'error' && (
          <div className="p-4">
            <ErrorState message={firstPage.error} onRetry={firstPage.reload} />
          </div>
        )}
        {firstPage.status === 'success' && items.length === 0 && (
          <div className="p-4">
            <EmptyState
              icon={<ScrollText />}
              title="Nenhum registro encontrado"
              description="Ajuste os filtros ou realize alguma ação na plataforma."
            />
          </div>
        )}
        {items.length > 0 && firstPage.status !== 'error' && (
          <>
            <DataTable
              caption="Log de auditoria"
              rows={items}
              columns={COLUMNS}
              rowKey={(record) => `${record.entity}#${record.entityId}#${record.timestamp}`}
            />
            {cursor && (
              <div className="border-border flex justify-center border-t p-4">
                <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
                  Carregar mais
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  )
}
