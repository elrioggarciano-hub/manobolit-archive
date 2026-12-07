import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/database/prisma'
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session'
import { TERM_LANGUAGES, TERM_PROVENANCE } from '@/lib/classification/ruleTerms'
import { recordAudit } from '@/lib/audit/auditLog'

export const dynamic = 'force-dynamic'

// PATCH /api/ml/rules/terms/:id { language?, provenance?, citation?, notes? } — metadata only; the term
// itself is edited on its rule (Admin → Classification Rules) (admin)
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  if (!(await verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const before = await prisma.ruleTerm.findUnique({ where: { id: params.id } })
    if (!before) return NextResponse.json({ error: 'Term not found' }, { status: 404 })
    const body = await request.json()
    const data: Record<string, unknown> = {}
    if (body.language !== undefined) {
      if (!(TERM_LANGUAGES as readonly string[]).includes(body.language)) return NextResponse.json({ error: `language must be one of ${TERM_LANGUAGES.join(', ')}` }, { status: 400 })
      data.language = body.language
      data.languageBasis = 'SET_BY_ADMIN'
    }
    if (body.provenance !== undefined) {
      if (!(TERM_PROVENANCE as readonly string[]).includes(body.provenance)) return NextResponse.json({ error: `provenance must be one of ${TERM_PROVENANCE.join(', ')}` }, { status: 400 })
      data.provenance = body.provenance
    }
    for (const f of ['citation', 'notes'] as const) {
      if (body[f] !== undefined) data[f] = typeof body[f] === 'string' && body[f].trim() ? body[f].trim().slice(0, 1000) : null
    }
    if (!Object.keys(data).length) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
    const term = await prisma.ruleTerm.update({ where: { id: params.id }, data })
    await recordAudit({ action: 'UPDATE', entityType: 'RuleTerm', entityId: term.id, summary: `Edited metadata of "${term.term}" (${term.ruleId})`, before, after: term })
    return NextResponse.json({ term })
  } catch (error) {
    console.error('PATCH /api/ml/rules/terms/[id] error:', error)
    return NextResponse.json({ error: 'Failed to update the term' }, { status: 500 })
  }
}
