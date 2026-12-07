-- Final-defense revision, phase 7: store the full score card with each saved classification
-- (additive; no existing data changed).
-- scoreCard: JSON of the decision (rule score, ML score and final score per genre, weights, threshold,
--            abstention reasons). NULL for classifications saved before this migration.
ALTER TABLE "Classification" ADD COLUMN IF NOT EXISTS "scoreCard" TEXT;
