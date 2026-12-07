import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/database/prisma'
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session'

export const dynamic = 'force-dynamic'

// GET /api/ml/audit?entityType=&action=&page=1&pageSize=50 — administrator audit trail (admin)
export async function GET(request: NextRequest) {
  if (!(await verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const sp = request.nextUrl.searchParams
    const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1)
    const pageSize = Math.min(200, Math.max(10, parseInt(sp.get('pageSize') || '50', 10) || 50))
    const where: any = {
      ...(sp.get('entityType') ? { entityType: sp.get('entityType') } : {}),
      ...(sp.get('action') ? { action: sp.get('action') } : {}),
      ...(sp.get('entityId') ? { entityId: sp.get('entityId') } : {}),
    }
    const [total, rows, types] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.auditLog.groupBy({ by: ['entityType'], _count: { _all: true } }),
    ])
    return NextResponse.json({ total, page, pageSize, rows, entityTypes: types.map(t => ({ entityType: t.entityType, count: t._count._all })) })
  } catch (error) {
    console.error('GET /api/ml/audit error:', error)
    return NextResponse.json({ error: 'Could not load the audit log' }, { status: 500 })
  }
}
