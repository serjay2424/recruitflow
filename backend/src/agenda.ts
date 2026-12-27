import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';

export const agendaChange = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(120),
  date: z.iso.date().min(10).refine(date => date >= '1900-01-01'),
  email: z.union([z.literal(''), z.string().trim().email().max(254).toLowerCase()]),
  done: z.boolean(),
  kind: z.enum(['Task', 'Interview']),
  time: z.string(),
}).strict().refine(item => item.kind === 'Task'
  ? item.time === ''
  : !!item.email && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time));

export async function saveAgenda(
  tx: Prisma.TransactionClient,
  recruiterId: string,
  changes: z.infer<typeof agendaChange>[],
) {
  for (const { id, email, ...fields } of changes) {
    if (email) {
      const candidate = await tx.candidate.findUnique({
        where: { recruiterId_email: { recruiterId, email } },
        select: { id: true },
      });
      if (!candidate) throw new BadRequestException('Unknown candidate');
    }
    const data = { ...fields, email: email || null };
    await tx.agendaEntry.upsert({
      where: { recruiterId_id: { recruiterId, id } },
      create: { recruiterId, id, ...data },
      update: data,
    });
  }
}
