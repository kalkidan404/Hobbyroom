import { prisma } from '../lib/prisma.js';

export interface CreateNotificationInput {
  recipientId: number;
  actorId: number | null;
  notificationType: string;
  summary: string;
  entityType?: string | null;
  entityId?: number | null;
}

export async function createNotification(input: CreateNotificationInput): Promise<void> {
  if (input.actorId !== null && input.recipientId === input.actorId) {
    return;
  }
  await prisma.notification.create({
    data: {
      recipientId: input.recipientId,
      actorId: input.actorId,
      notificationType: input.notificationType,
      summary: input.summary,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
    },
  });
}
