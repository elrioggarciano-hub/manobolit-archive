import { NextRequest, NextResponse } from 'next/server'
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session'
import { listRuleTerms, syncRuleTerms } from '@/lib/classification/ruleTerms'
import { recordAudit } from '@/lib/audit/auditLog'

export const dynamic = 'force-dynamic'
const isAdmin = (r: NextRequest) => verifySessionToken(r.cookies.get(SESSION_COOKIE_NAME)?.value)

// GET /api/ml/rules/terms — keyword repository with computed exclusion status and archive counts (admin)
export async function GET(request: NextRequest) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json({ terms: await listRuleTerms() })
  } catch (error) {
    console.error('GET /api/ml/rules/terms error:', error)
    return NextResponse.json({ error: 'Could not load the keyword repository. Has migration 20261204_revision_phase3 been applied?' }, { status: 500 })
  }
}

// POST /api/ml/rules/terms { action: 'sync' } — create rows for rule terms that have none (admin)
export async function POST(request: NextRequest) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  if (body.action !== 'sync') return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  const result = await syncRuleTerms(undefined, 'NOT_RECORDED')
  await recordAudit({ action: 'UPDATE', entityType: 'RuleTerm', summary: `Synchronised keyword repository: ${result.created} new, ${result.reactivated} restored, ${result.retired} no longer in a rule`, after: result })
  return NextResponse.json({ result })
}
