import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/database/prisma'
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session'
import { scanEntries } from '@/lib/lexicon/vocabularyStore'
import { recordAudit } from '@/lib/audit/auditLog'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const isAdmin = (r: NextRequest) => verifySessionToken(r.cookies.get(SESSION_COOKIE_NAME)?.value)
const STATUSES = ['PENDING', 'APPROVED', 'REJECTED']
const SORTS: Record<string, any> = {
  occurrences: [{ occurrences: 'desc' }, { normalized: 'asc' }],
  alpha: [{ normalized: 'asc' }],
  newest: [{ createdAt: 'desc' }],
  reviewed: [{ reviewedAt: 'desc' }],
}

// GET /api/ml/vocabulary?status=PENDING&q=&page=1&pageSize=25&sort=occurrences&attested=1 — review queue (admin)
export async function GET(request: NextRequest) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const sp = request.nextUrl.searchParams
    const status = STATUSES.includes(sp.get('status') || '') ? sp.get('status')! : undefined
    const q = (sp.get('q') || '').trim().toLowerCase()
    const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1)
    const pageSize = Math.min(100, Math.max(5, parseInt(sp.get('pageSize') || '25', 10) || 25))
    const where: any = {
      ...(status ? { status } : {}),
      ...(q ? { OR: [{ normalized: { contains: q } }, { word: { contains: q, mode: 'insensitive' } }, { contexts: { contains: q, mode: 'insensitive' } }] } : {}),
      ...(sp.get('attested') === '1' ? { bibleAttested: true } : {}),
      ...(sp.get('duplicates') === '1' ? { NOT: { possibleDuplicates: '[]' } } : {}),
    }
    const [total, items, counts] = await Promise.all([
      prisma.pendingVocabulary.count({ where }),
      prisma.pendingVocabulary.findMany({ where, orderBy: SORTS[sp.get('sort') || 'occurrences'] || SORTS.occurrences, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.pendingVocabulary.groupBy({ by: ['status'], _count: { _all: true } }),
    ])
    return NextResponse.json({
      total, page, pageSize,
      counts: Object.fromEntries(counts.map(c => [c.status, c._count._all])),
      items: items.map(i => ({ ...i, contexts: JSON.parse(i.contexts || '[]'), possibleDuplicates: JSON.parse(i.possibleDuplicates || '[]') })),
    })
  } catch (error) {
    console.error('GET /api/ml/vocabulary error:', error)
    return NextResponse.json({ error: 'Could not load the vocabulary queue. Has migration 20261204_revision_phase2 been applied?' }, { status: 500 })
  }
}

// POST /api/ml/vocabulary { action: 'scan', entryIds?: string[] } — extract unknown words from archive entries (admin)
export async function POST(request: NextRequest) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const body = await request.json().catch(() => ({}))
    if (body.action !== 'scan') return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    const ids = Array.isArray(body.entryIds) && body.entryIds.length ? body.entryIds.map(String) : undefined
    const summary = await scanEntries(ids)
    await recordAudit({ action: 'SCAN', entityType: 'PendingVocabulary', summary: `Scanned ${summary.sourcesScanned} entries: ${summary.totalWords} words, ${summary.candidateForms} not in the lexicon (${summary.created} new, ${summary.updated} updated)`, after: summary })
    return NextResponse.json({ summary })
  } catch (error: any) {
    console.error('POST /api/ml/vocabulary error:', error)
    return NextResponse.json({ error: 'Scan failed: ' + (error?.message || error) }, { status: 500 })
  }
}
