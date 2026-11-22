import { env } from '@/config/env'

import { apiClient } from './api/apiClient'

export type AuditAction = 'CREATE' | 'READ' | 'UPDATE' | 'DELETE'
export type AuditEntity = 'USER' | 'EVENT' | 'ORDER' | 'TICKET'

export interface AuditRecord {
  action: AuditAction
  entity: AuditEntity
  entityId: string
  actorId: string
  service: string
  data?: unknown
  timestamp: string
}

export interface AuditQuery {
  entity?: AuditEntity
  entityId?: string
  actorId?: string
  action?: AuditAction
  limit?: number
  cursor?: string
}

export interface AuditPage {
  items: AuditRecord[]
  nextCursor: string | null
}

/** CRUD audit log, stored by the backend in Amazon DynamoDB. Not available in mock mode. */
export const auditService = {
  getAuditLogs(query: AuditQuery): Promise<AuditPage> {
    if (env.useMocks) return Promise.resolve({ items: [], nextCursor: null })
    return apiClient.get<AuditPage>('/admin/audit-logs', { query: { ...query } })
  },
}
