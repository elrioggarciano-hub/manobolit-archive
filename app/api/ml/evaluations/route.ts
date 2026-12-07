import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/database/prisma'
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session'

export const dynamic = 'force-dynamic'

// GET /api/ml/evaluations?task=GENRE&protocol=NESTED_CV — evaluation history (admin, read-only).
// Every figure comes from EvaluationRun/EvaluationResult rows written by the evaluation scripts;
// nothing here computes or edits a metric.
export async function GET(request: NextRequest) {
  if (!(await verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const sp = request.nextUrl.searchParams
    const where: any = {
      ...(sp.get('task') ? { task: sp.get('task') } : {}),
      ...(sp.get('protocol') ? { protocol: sp.get('protocol') } : {}),
    }
    const runs = await prisma.evaluationRun.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        datasetVersion: { select: { id: true, fingerprint: true, size: true, labelCounts: true, description: true } },
        results: {
          select: { id: true, system: true, accuracy: true, macroPrecision: true, macroRecall: true, macroF1: true, weightedF1: true, coverage: true, accuracyOnAnswered: true },
          orderBy: { system: 'asc' },
        },
      },
    })
    return NextResponse.json({
      runs: runs.map(r => ({
        ...r,
        config: safeJson(r.config),
        datasetVersion: r.datasetVersion ? { ...r.datasetVersion, labelCounts: safeJson(r.datasetVersion.labelCounts) } : null,
      })),
    })
  } catch (error) {
    console.error('GET /api/ml/evaluations error:', error)
    return NextResponse.json({ error: 'Could not load the evaluation history' }, { status: 500 })
  }
}

function safeJson(s: string | null | undefined) {
  if (!s) return null
  try { return JSON.parse(s) } catch { return s }
}
