import crypto from "crypto";
import type { ChatConversation, ChatMessage } from "@prisma/client";
import { env } from "../../lib/env";
import { HttpError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { AuthenticatedUser } from "../../middleware/auth";
import type {
  CreateSupportConversationInput,
  SendSupportMessageInput
} from "./support.schemas";

export interface SupportMessageDto {
  id: string;
  sender: "customer" | "admin";
  senderName: string;
  text: string;
  createdAt: string;
}

export interface SupportConversationDto {
  id: string;
  customerName: string;
  customerEmail: string;
  status: string;
  unreadByAdmin: number;
  unreadByCustomer: number;
  createdAt: string;
  updatedAt: string;
  messages: SupportMessageDto[];
  guestToken?: string;
}

function signGuestSupportToken(conversationId: string): string {
  return crypto
    .createHmac("sha256", env.OTP_HMAC_SECRET)
    .update(`support-guest:${conversationId}`)
    .digest("hex");
}

function verifyGuestSupportToken(conversationId: string, token: string | undefined): boolean {
  if (!token) return false;
  const expected = Buffer.from(signGuestSupportToken(conversationId), "hex");
  const candidate = Buffer.from(token.trim(), "hex");
  if (expected.length !== candidate.length) return false;
  return crypto.timingSafeEqual(expected, candidate);
}

function serializeMessage(row: ChatMessage): SupportMessageDto {
  return {
    id: row.id,
    sender: row.sender,
    senderName: row.senderName,
    text: row.text,
    createdAt: row.createdAt.toISOString()
  };
}

function serializeConversation(
  row: ChatConversation & { messages: ChatMessage[] },
  guestToken?: string
): SupportConversationDto {
  return {
    id: row.id,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    status: row.status,
    unreadByAdmin: row.unreadByAdmin,
    unreadByCustomer: row.unreadByCustomer,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    messages: row.messages.map(serializeMessage),
    ...(guestToken ? { guestToken } : {})
  };
}

export async function createSupportConversation(
  input: CreateSupportConversationInput,
  user?: AuthenticatedUser
): Promise<SupportConversationDto> {
  const customerName = user ? user.name.trim() || input.customerName.trim() : input.customerName.trim();
  const customerEmail = user
    ? user.email.trim() || input.customerEmail.trim().toLowerCase()
    : input.customerEmail.trim().toLowerCase();

  const conversation = await prisma.chatConversation.create({
    data: {
      customerName,
      customerEmail,
      userId: user?.id ?? null,
      unreadByAdmin: 1,
      messages: {
        create: {
          sender: "customer",
          senderName: customerName,
          text: input.message.trim()
        }
      }
    },
    include: { messages: { orderBy: { createdAt: "asc" } } }
  });

  const guestToken = user ? undefined : signGuestSupportToken(conversation.id);
  return serializeConversation(conversation, guestToken);
}

async function findAuthorizedConversation(
  id: string,
  user?: AuthenticatedUser,
  guestToken?: string
): Promise<ChatConversation & { messages: ChatMessage[] }> {
  const conversation = await prisma.chatConversation.findUnique({
    where: { id },
    include: { messages: { orderBy: { createdAt: "asc" } } }
  });
  if (!conversation) {
    throw new HttpError(404, "Support conversation not found.", "NOT_FOUND");
  }

  const ownedByUser = Boolean(user && conversation.userId && conversation.userId === user.id);
  const authorizedGuest =
    !conversation.userId && verifyGuestSupportToken(conversation.id, guestToken);

  if (!ownedByUser && !authorizedGuest) {
    throw new HttpError(404, "Support conversation not found.", "NOT_FOUND");
  }
  return conversation;
}

export async function getSupportConversation(
  id: string,
  user?: AuthenticatedUser,
  guestToken?: string
): Promise<SupportConversationDto> {
  await findAuthorizedConversation(id, user, guestToken);
  const conversation = await prisma.chatConversation.update({
    where: { id },
    data: { unreadByCustomer: 0 },
    include: { messages: { orderBy: { createdAt: "asc" } } }
  });
  return serializeConversation(conversation);
}

export async function sendCustomerSupportMessage(
  conversationId: string,
  input: SendSupportMessageInput,
  user?: AuthenticatedUser,
  guestToken?: string
): Promise<SupportConversationDto> {
  const conversation = await findAuthorizedConversation(conversationId, user, guestToken);

  await prisma.chatConversation.update({
    where: { id: conversationId },
    data: {
      status: "open",
      unreadByAdmin: { increment: 1 },
      messages: {
        create: {
          sender: "customer",
          senderName: conversation.customerName,
          text: input.message.trim()
        }
      }
    }
  });
  return getSupportConversation(conversationId, user, guestToken);
}

export async function listSupportConversations(): Promise<SupportConversationDto[]> {
  const conversations = await prisma.chatConversation.findMany({
    orderBy: { updatedAt: "desc" },
    include: { messages: { orderBy: { createdAt: "asc" } } }
  });
  return conversations.map((row) => serializeConversation(row));
}

export async function sendAdminSupportMessage(
  conversationId: string,
  input: SendSupportMessageInput,
  admin: AuthenticatedUser
): Promise<SupportConversationDto> {
  const existingConversation = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    select: { id: true }
  });
  if (!existingConversation) {
    throw new HttpError(404, "Support conversation not found.", "NOT_FOUND");
  }

  await prisma.chatConversation.update({
    where: { id: conversationId },
    data: {
      status: "open",
      unreadByAdmin: 0,
      unreadByCustomer: { increment: 1 },
      messages: {
        create: {
          sender: "admin",
          senderName: admin.name,
          text: input.message.trim()
        }
      }
    }
  });
  const updatedConversation = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    include: { messages: { orderBy: { createdAt: "asc" } } }
  });
  if (!updatedConversation) {
    throw new HttpError(404, "Support conversation not found.", "NOT_FOUND");
  }
  return serializeConversation(updatedConversation);
}

export async function updateSupportConversationStatus(
  conversationId: string,
  status: "open" | "resolved"
): Promise<SupportConversationDto> {
  const existing = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    select: { id: true }
  });
  if (!existing) {
    throw new HttpError(404, "Support conversation not found.", "NOT_FOUND");
  }

  const updated = await prisma.chatConversation.update({
    where: { id: conversationId },
    data: {
      status,
      ...(status === "resolved" ? { unreadByAdmin: 0 } : {})
    },
    include: { messages: { orderBy: { createdAt: "asc" } } }
  });
  return serializeConversation(updated);
}
