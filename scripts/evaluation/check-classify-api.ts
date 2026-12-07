// Calls POST /api/classify for every verified archive entry, the way the Classification page does
// (explainEntryId only, so no Classification row is written), and records the score card, location and
// theme evidence. These are IN-SAMPLE results (the active model was trained on these entries): they check
// that the API is consistent and transparent, not how well it generalises.
// Usage: npx ts-node -P scripts/evaluation/tsconfig.json scripts/evaluation/check-classify-api.ts http://localhost:3100
import 'dotenv/config'
import { prisma } from '../../lib/database/prisma'

async function main() {
  const base = process.argv[2] || 'http://localhost:3100'
  const entries = await prisma.literatureEntry.findMany({ where: { reviewStatus: 'VERIFIED' }, orderBy: [{ type: 'asc' }, { sourceOrder: 'asc' }, { title: 'asc' }] })
  let agree = 0, abstained = 0, consistent = 0
  const basisCount: Record<string, number> = {}
  let ownTheme = 0, corpusThemes = 0
  for (const e of entries) {
    const res = await fetch(`${base}/api/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: [e.transcription, e.translation].filter(Boolean).join(' '), content: [e.transcription, e.translation].filter(Boolean).join(' '), transcription: e.transcription, additionalContext: e.transcription, translation: e.translation, explainEntryId: e.id, title: e.title, communityLocation: e.communityLocation, municipality: e.municipality, barangay: e.barangay }),
    })
    const { result: r } = await res.json()
    const sc = r.scoreCard
    const label = e.verifiedGenre || e.genre
    if (sc.decision === label) agree++
    if (sc.abstained) abstained++
    // the reported genre must equal the score card's decision, and final = w·rule + (1−w)·ML for every row
    const arithmeticOk = sc.rows.every((x: any) => Math.abs(x.final - (sc.weights.rule * x.ruleScore + sc.weights.ml * x.mlScore)) < 0.002)
    if (r.genre.value === sc.decision && arithmeticOk) consistent++
    r.themeExplanations.forEach((t: any) => { if (t.fromThisEntry) ownTheme++; if (t.corpusDocuments) corpusThemes++ })
    basisCount[r.locationResolution.basis] = (basisCount[r.locationResolution.basis] || 0) + 1
    const top = sc.rows.slice(0, 2).map((x: any) => `${x.genre} ${x.final} (rule ${x.ruleScore}, ml ${x.mlScore})`).join(' > ')
    console.log(`${(e.title).slice(0, 44).padEnd(44)} true ${label.padEnd(8)} → ${sc.decision.padEnd(12)} ${sc.abstained ? '[' + sc.abstentionReasons.join(',') + '] ' : ''}${sc.flags.length ? '{' + sc.flags.join(',') + '} ' : ''}| ${top}`)
    console.log(`    highlights ${r.highlights.length} (unlocated ${r.unlocatedTerms.length}) | location: ${r.locationResolution.label} [${r.locationResolution.basis}] | themes: ${r.themeExplanations.map((t: any) => `${t.value}<${t.basis}${t.matchedTerms.length ? ':' + t.matchedTerms.slice(0, 3).join('/') : ''}${t.similarEntries.length ? ':' + t.similarEntries.length + ' similar' : ''}${t.fromThisEntry ? ':own-verified-theme' : ''}${t.corpusDocuments ? ':' + t.corpusDocuments + ' corpus docs' : ''}>`).join(', ') || '—'}`)
  }
  console.log(`\nIn-sample agreement with the verified genre: ${agree}/${entries.length}; abstained ${abstained}; genre = score-card decision and arithmetic correct: ${consistent}/${entries.length}`)
  console.log('Location basis counts:', JSON.stringify(basisCount))
  console.log(`Theme explanations flagged as the entry's own verified theme: ${ownTheme}; supported by training-corpus documents: ${corpusThemes}`)
}
main().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => prisma.$disconnect())
