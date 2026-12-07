import { PrismaClient } from '../../src/generated/prisma'
import { PrismaPg } from '@prisma/adapter-pg'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Prisma 7's "client" engine requires a driver adapter rather than reading the
// datasource url directly. Connects to the Supabase Postgres database via
// DATABASE_URL (transaction pooler, see .env).
const connectionString = process.env.DATABASE_URL || process.env.DIRECT_URL
// Timeouts so that a dropped connection fails instead of waiting forever. Without them, a query on a dead
// socket never settled, and the cached in-flight lexicon load made every later translation request wait
// with it (seen in Phase 7 testing). The callers already fall back to their cached or bundled data on error.
// The limits are generous: the longest normal reads (Bible index, training data) finish in a few seconds.
const adapter = new PrismaPg({
  connectionString,
  connectionTimeoutMillis: 30_000, // waiting to open or borrow a connection
  query_timeout: 120_000, // one query, client side
  keepAlive: true,
})

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

