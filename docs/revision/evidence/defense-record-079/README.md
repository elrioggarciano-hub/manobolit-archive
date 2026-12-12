# Source of the 0.79 figure (minutes item 16)

`model-registry-defense.txt` is the read-only output of a query of the MLModelRegistry table on
December 12, 2026, for the two model versions that were in use before and at the final defense:

- colab-20261123-013323 (registered November 23, 2026)
- auto-20261126-141054 (registered November 26, 2026; the model shown at the defense)

Both records store the metrics of one leave-one-out evaluation on the 22 verified entries:

| Stored value | Field | Reported at the defense as |
|---|---|---|
| 0.7273 | accuracy (model alone) | 72.7% |
| 0.7727 | rulesOnly.accuracy | 77% |
| 0.9091 | ruleBasedPlusML.accuracy | 90.9% |
| 0.7917 | rulesOnly.macroPrecision | 0.79 |
| 0.7938 (0.7937 in the colab record) | rulesOnly.macroRecall | 0.79 |
| 0.7781 | rulesOnly.macroF1 | (not reported) |

The defense dashboard (commit 74478d1, app/dashboard/page.tsx) read these fields and showed
"Rules alone: 77.3% · ML alone: 72.7%" beside the combined 90.9%. The 0.79 figure is the macro
precision and macro recall of the rules alone in the same record, rounded to two decimals.
All values are in-sample (the rule keywords were partly written from the same 22 entries).

Query script: read-only `findMany` on mLModelRegistry for the two versions; metrics printed
without per-class arrays. No record was changed.
