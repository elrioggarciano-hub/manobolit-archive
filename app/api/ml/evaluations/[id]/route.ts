import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/database/prisma'
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth/session'

export const dynamic = 'force-dynamic'

// GET /api/ml/evaluations/:id — one run with per-system confusion matrix, per-class metrics and
// per-entry predictions (admin, read-only).
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  if (!(await verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const run = await prisma.evaluationRun.findUnique({
      where: { id: params.id },
      include: { datasetVersion: { select: { id: true, fingerprint: true, size: true, labelCounts: true, description: true, createdAt: true } }, results: { orderBy: { system: 'asc' } } },
    })
    if (!run) return NextResponse.json({ error: 'Evaluation run not found' }, { status: 404 })
    const j = (s: string | null | undefined) => { if (!s) return null; try { return JSON.parse(s) } catch { return s } }
    return NextResponse.json({
      ...run,
      config: j(run.config),
      datasetVersion: run.datasetVersion ? { ...run.datasetVersion, labelCounts: j(run.datasetVersion.labelCounts) } : null,
      results: run.results.map(r => ({ ...r, labels: j(r.labels), confusionMatrix: j(r.confusionMatrix), perClass: j(r.perClass), predictions: j(r.predictions) })),
    })
  } catch (error) {
    console.error('GET /api/ml/evaluations/[id] error:', error)
    return NextResponse.json({ error: 'Could not load the evaluation run' }, { status: 500 })
  }
}
