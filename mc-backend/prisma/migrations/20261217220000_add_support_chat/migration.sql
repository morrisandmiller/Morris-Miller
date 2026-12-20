DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'ChatSender'
      AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())
  ) THEN
    EXECUTE 'CREATE TYPE "ChatSender" AS ENUM (''customer'', ''admin'')';
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "ChatConversation" (
    "id" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerEmail" TEXT NOT NULL,
    "userId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "unreadByAdmin" INTEGER NOT NULL DEFAULT 1,
    "unreadByCustomer" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatConversation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ChatMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "sender" "ChatSender" NOT NULL,
    "senderName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ChatConversation_status_updatedAt_idx"
ON "ChatConversation"("status", "updatedAt");

CREATE INDEX IF NOT EXISTS "ChatConversation_userId_idx"
ON "ChatConversation"("userId");

CREATE INDEX IF NOT EXISTS "ChatMessage_conversationId_createdAt_idx"
ON "ChatMessage"("conversationId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ChatConversation_userId_fkey'
      AND conrelid = '"ChatConversation"'::regclass
  ) THEN
    ALTER TABLE "ChatConversation"
    ADD CONSTRAINT "ChatConversation_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ChatMessage_conversationId_fkey'
      AND conrelid = '"ChatMessage"'::regclass
  ) THEN
    ALTER TABLE "ChatMessage"
    ADD CONSTRAINT "ChatMessage_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "ChatConversation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;
