import { Request, Response } from 'express';
import { AdminService } from '../services/adminService.ts';
import { ProviderService } from '../services/providerService.ts';
import { SupportService } from '../services/supportService.ts';
import { ValidationError } from '../utils/errors.ts';
import {
  validateAdminReason,
  validateCreateBlock,
  validateCreateListing,
  validateListingDecision,
  validateProviderDecision,
  validateSupportCase,
  validateUpdateListing,
} from '../validators/schemas.ts';

export class ProviderController {
  constructor(private readonly providerService: ProviderService) {}

  getProfile = async (req: Request, res: Response): Promise<void> => {
    const profile = await this.providerService.getProfile(req.auth!);
    res.status(200).json({ success: true, data: { profile } });
  };

  listListings = async (req: Request, res: Response): Promise<void> => {
    const listings = await this.providerService.listListings(req.auth!);
    res.status(200).json({ success: true, data: { listings } });
  };

  createListing = async (req: Request, res: Response): Promise<void> => {
    const payload = validateCreateListing(req.body);
    const listing = await this.providerService.createListing(req.auth!, payload);
    res.status(201).json({ success: true, data: { listing } });
  };

  updateListing = async (req: Request, res: Response): Promise<void> => {
    const updates = validateUpdateListing(req.body);
    const listing = await this.providerService.updateListing(
      req.auth!,
      String(req.params.id),
      updates
    );
    res.status(200).json({ success: true, data: { listing } });
  };

  listBlocks = async (req: Request, res: Response): Promise<void> => {
    const blocks = await this.providerService.listBlocks(req.auth!);
    res.status(200).json({ success: true, data: { blocks } });
  };

  createBlock = async (req: Request, res: Response): Promise<void> => {
    const payload = validateCreateBlock(req.body);
    const block = await this.providerService.createBlock(req.auth!, payload);
    res.status(201).json({ success: true, data: { block } });
  };

  deleteBlock = async (req: Request, res: Response): Promise<void> => {
    await this.providerService.deleteBlock(req.auth!, String(req.params.id));
    res.status(204).end();
  };

  listBookings = async (req: Request, res: Response): Promise<void> => {
    const bookings = await this.providerService.listBookings(req.auth!);
    res.status(200).json({ success: true, data: { bookings } });
  };

  updateBookingStatus = async (req: Request, res: Response): Promise<void> => {
    const status = req.body?.status;
    if (status !== 'in_progress' && status !== 'completed') {
      throw new ValidationError("status must be 'in_progress' or 'completed'.");
    }
    const booking = await this.providerService.updateBookingStatus(
      req.auth!,
      String(req.params.id),
      status
    );
    res.status(200).json({ success: true, data: { booking } });
  };
}

export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  listCases = async (req: Request, res: Response): Promise<void> => {
    const cases = await this.supportService.listCases(req.auth!);
    res.status(200).json({ success: true, data: { supportCases: cases } });
  };

  createCase = async (req: Request, res: Response): Promise<void> => {
    const payload = validateSupportCase(req.body);
    const supportCase = await this.supportService.createCase(req.auth!, payload);
    res.status(201).json({ success: true, data: { supportCase } });
  };
}

export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  getOverview = async (req: Request, res: Response): Promise<void> => {
    const data = await this.adminService.getOverview(req.auth!);
    res.status(200).json({ success: true, data });
  };

  search = async (req: Request, res: Response): Promise<void> => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const data = await this.adminService.searchCrossTenant(req.auth!, q);
    res.status(200).json({ success: true, data });
  };

  reviewProvider = async (req: Request, res: Response): Promise<void> => {
    const { decision, reason } = validateProviderDecision(req.body);
    const provider = await this.adminService.reviewProvider(
      req.auth!,
      String(req.params.id),
      decision,
      reason
    );
    res.status(200).json({ success: true, data: { provider } });
  };

  reviewListing = async (req: Request, res: Response): Promise<void> => {
    const { decision, reason } = validateListingDecision(req.body);
    const listing = await this.adminService.reviewListing(
      req.auth!,
      String(req.params.id),
      decision,
      reason
    );
    res.status(200).json({ success: true, data: { listing } });
  };

  toggleListingSuspension = async (req: Request, res: Response): Promise<void> => {
    const { reason, obj } = validateAdminReason(req.body, 'reason');
    if (typeof obj.suspend !== 'boolean') {
      throw new ValidationError('suspend boolean flag is required.');
    }
    const listing = await this.adminService.toggleListingSuspension(
      req.auth!,
      String(req.params.id),
      obj.suspend,
      reason
    );
    res.status(200).json({ success: true, data: { listing } });
  };

  toggleUserSuspension = async (req: Request, res: Response): Promise<void> => {
    const { reason, obj } = validateAdminReason(req.body, 'reason');
    if (typeof obj.suspend !== 'boolean') {
      throw new ValidationError('suspend boolean flag is required.');
    }
    const user = await this.adminService.toggleUserSuspension(
      req.auth!,
      String(req.params.id),
      obj.suspend,
      reason
    );
    res.status(200).json({ success: true, data: { user } });
  };

  resolveSupportCase = async (req: Request, res: Response): Promise<void> => {
    const { reason: notes } = validateAdminReason(req.body, 'notes');
    const supportCase = await this.adminService.resolveSupportCase(
      req.auth!,
      String(req.params.id),
      notes
    );
    res.status(200).json({ success: true, data: { supportCase } });
  };

  reconcileBooking = async (req: Request, res: Response): Promise<void> => {
    const { reason, obj } = validateAdminReason(req.body, 'reason');
    const action = obj.action;
    if (action !== 'confirm' && action !== 'refund') {
      throw new ValidationError("action must be 'confirm' or 'refund'.");
    }
    const booking = await this.adminService.reconcileBooking(
      req.auth!,
      String(req.params.id),
      action,
      reason
    );
    res.status(200).json({ success: true, data: { booking } });
  };

  listAuditEvents = async (req: Request, res: Response): Promise<void> => {
    const auditEvents = await this.adminService.listAuditEvents(req.auth!);
    res.status(200).json({ success: true, data: { auditEvents } });
  };
}
