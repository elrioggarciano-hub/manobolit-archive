// Administrator audit trail (AuditLog table). Writing the log must never make the action itself fail.
import { prisma } from '../database/prisma'
import type { Prisma } from '../../src/generated/prisma'

export type AuditAction =
  | 'CREATE' | 'UPDATE' | 'DELETE' | 'VERIFY' | 'APPROVE' | 'REJECT'
  | 'RETRAIN' | 'IMPORT' | 'ACTIVATE' | 'SCAN'

// Large fields that must not be copied into the log
const DROP_FIELDS = new Set(['artifact', 'pdfBase64', 'modelJson', 'loocvJson'])
const MAX_JSON = 20_000

function snapshot(value: unknown): string | null {
  if (value === undefined || value === null) return null
  try {
    const json = JSON.stringify(value, (k, v) => (DROP_FIELDS.has(k) ? '[omitted]' : v))
    return json.length > MAX_JSON ? json.slice(0, MAX_JSON) + '…[truncated]' : json
  } catch {
    return null
  }
}

export async function recordAudit(e: {
  action: AuditAction
  entityType: string
  entityId?: string | null
  summary: string
  before?: unknown
  after?: unknown
  actor?: string
}, db: Pick<Prisma.TransactionClient, 'auditLog'> = prisma): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId ?? null,
        actor: e.actor || 'admin',
        summary: e.summary.slice(0, 1000),
        before: snapshot(e.before),
        after: snapshot(e.after),
      },
    })
  } catch (err: any) {
    console.warn('[AuditLog] could not record:', err?.message || err)
  }
}
