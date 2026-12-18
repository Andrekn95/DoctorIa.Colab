-- ============================================================================
-- MIGRATION: Add Google Calendar Connection and ClinicalNote.citaId
-- ============================================================================

-- 1. Add citaId column to ClinicalNote (if not exists)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'ClinicalNote' AND column_name = 'citaId'
    ) THEN
        ALTER TABLE "ClinicalNote" ADD COLUMN "citaId" TEXT;
        CREATE INDEX "ClinicalNote_citaId_idx" ON "ClinicalNote"("citaId");
        ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_citaId_fkey" 
            FOREIGN KEY ("citaId") REFERENCES "Cita"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END
$$;

-- 2. Create GoogleCalendarConnection table (if not exists)
CREATE TABLE IF NOT EXISTS "GoogleCalendarConnection" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) DEFAULT now(),
    "updatedAt" TIMESTAMP(3) DEFAULT now(),
    "userId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "expiresAt" TIMESTAMP(3),
    "calendarId" TEXT,
    "isConnected" BOOLEAN DEFAULT false,

    PRIMARY KEY ("id")
);

-- 3. Create indexes for GoogleCalendarConnection
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE tablename = 'GoogleCalendarConnection' AND indexname = 'GoogleCalendarConnection_userId_key'
    ) THEN
        CREATE UNIQUE INDEX "GoogleCalendarConnection_userId_key" ON "GoogleCalendarConnection"("userId");
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE tablename = 'GoogleCalendarConnection' AND indexname = 'GoogleCalendarConnection_userId_idx'
    ) THEN
        CREATE INDEX "GoogleCalendarConnection_userId_idx" ON "GoogleCalendarConnection"("userId");
    END IF;
END
$$;

-- 4. Add foreign key to GoogleCalendarConnection (if not exists)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.constraint_column_usage 
        WHERE constraint_name = 'GoogleCalendarConnection_userId_fkey'
    ) THEN
        ALTER TABLE "GoogleCalendarConnection" ADD CONSTRAINT "GoogleCalendarConnection_userId_fkey" 
            FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END
$$;

-- 5. Add googleCalendarConnections array field to User (Prisma relation field)
-- Note: This is handled by Prisma's generated relations, not a physical DB column
-- The relation is defined in schema.prisma as: googleCalendarConnections GoogleCalendarConnection[]