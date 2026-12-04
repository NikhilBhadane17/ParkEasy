import { RequestContext, SupportCase, SupportCategory } from '../models/types.ts';
import { SupportAuditRepository } from '../repositories/supportRepository.ts';
import { generateId } from '../utils/crypto.ts';

export class SupportService {
  constructor(private readonly supportRepo: SupportAuditRepository) {}

  listCases(ctx: RequestContext): SupportCase[] {
    if (ctx.role === 'admin') {
      return this.supportRepo.listAllSupportCasesForAdmin();
    }
    return this.supportRepo.listSupportCasesByReporter(ctx.userId);
  }

  createCase(
    ctx: RequestContext,
    input: {
      bookingReference?: string;
      listingId?: string;
      category: SupportCategory;
      message: string;
    }
  ): SupportCase {
    const nowIso = new Date().toISOString();
    const trackingRef = `SUP-2026-${Math.floor(310 + Math.random() * 680)}`;
    const sc: SupportCase = {
      id: generateId('sup'),
      trackingRef,
      bookingReference: input.bookingReference,
      listingId: input.listingId,
      reporterId: ctx.userId,
      reporterName: ctx.userName,
      category: input.category,
      message: input.message,
      status: 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return this.supportRepo.createSupportCase(sc);
  }
}
