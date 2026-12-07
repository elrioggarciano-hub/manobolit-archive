-- Final-defense revision, phase 5: transcription provenance (additive; no existing data changed).
-- transcriptionSource:
--   SOURCE_DOCUMENT        copied from the source study / document
--   MANUAL_FROM_RECORDING  typed by a person while listening to the recording
--   AUTOMATIC_REVIEWED     speech-recognition draft corrected by a person who listened to the recording
--   AUTOMATIC_DRAFT        speech-recognition draft not yet reviewed (cannot be verified)
--   NULL                   not recorded (all entries that existed before this migration)
ALTER TABLE "LiteratureEntry" ADD COLUMN IF NOT EXISTS "transcriptionSource" TEXT;
ALTER TABLE "LiteratureEntry" ADD COLUMN IF NOT EXISTS "transcribedBy" TEXT;
ALTER TABLE "LiteratureEntry" ADD COLUMN IF NOT EXISTS "transcribedAt" TIMESTAMP(3);
ALTER TABLE "LiteratureEntry" ADD COLUMN IF NOT EXISTS "transcriptionNotes" TEXT;
