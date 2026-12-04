import { Request, Response } from 'express';
import { AdminService } from '../services/adminService.ts';
import { ProviderService } from '../services/providerService.ts';
import { SupportService } from '../services/supportService.ts';
import {
  validateAdminReason,
  validateCreateBlock,
  validateCreateListing,
  validateListingDecision,
  validateProviderDecision,
  validateSupportCase,
  validateUpdateListing,
} from '../validators/schemas.ts';
import { ValidationError } from '../utils/errors.ts';

export class ProviderController {
  constructor(private readonly providerService: ProviderService) {}

  getProfile = (req: Request, res: Response): void => {
    const profile = this.providerService.getProfile(req.auth!);
    res.status(200).json({ success: true, data: { profile } });
  };

  listListings = (req: Request, res: Response): void => {
    const listings = this.providerService.listListings(req.auth!);
    res.status(200).json({ success: true, data: { listings } });
  };

  createListing = (req: Request, res: Response): void => {
    const payload = validateCreateListing(req.body);
    const listing = this.providerService.createListing(req.auth!, payload);
    res.status(201).json({ success: true, data: { listing } });
  };

  updateListing = (req: Request, res: Response): void => {
    const updates = validateUpdateListing(req.body);
    const listing = this.providerService.updateListing(req.auth!, String(req.params.id), updates);
    res.status(200).json({ success: true, data: { listing } });
  };

  listBlocks = (req: Request, res: Response): void => {
    const blocks = this.providerService.listBlocks(req.auth!);
    res.status(200).json({ success: true, data: { blocks } });
  };

  createBlock = (req: Request, res: Response): void => {
    const payload = validateCreateBlock(req.body);
    const block = this.providerService.createBlock(req.auth!, payload);
    res.status(201).json({ success: true, data: { block } });
  };

  deleteBlock = (req: Request, res: Response): void => {
    this.providerService.deleteBlock(req.auth!, String(req.params.id));
    res.status(204).end();
  };

  listBookings = (req: Request, res: Response): void => {
    const bookings = this.providerService.listBookings(req.auth!);
    res.status(200).json({ success: true, data: { bookings } });
  };

  updateBookingStatus = (req: Request, res: Response): void => {
    const status = req.body?.status;
    if (status !== 'in_progress' && status !== 'completed') {
      throw new ValidationError("status must be 'in_progress' or 'completed'.");
    }
    const booking = this.providerService.updateBookingStatus(
      req.auth!,
      String(req.params.id),
      status
    );
    res.status(200).json({ success: true, data: { booking } });
  };
}

export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  listCases = (req: Request, res: Response): void => {
    const cases = this.supportService.listCases(req.auth!);
    res.status(200).json({ success: true, data: { supportCases: cases } });
  };

  createCase = (req: Request, res: Response): void => {
    const payload = validateSupportCase(req.body);
    const supportCase = this.supportService.createCase(req.auth!, payload);
    res.status(201).json({ success: true, data: { supportCase } });
  };
}

export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  getOverview = (req: Request, res: Response): void => {
    const data = this.adminService.getOverview(req.auth!);
    res.status(200).json({ success: true, data });
  };

  search = (req: Request, res: Response): void => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const data = this.adminService.searchCrossTenant(req.auth!, q);
    res.status(200).json({ success: true, data });
  };

  reviewProvider = (req: Request, res: Response): void => {
    const { decision, reason } = validateProviderDecision(req.body);
    const provider = this.adminService.reviewProvider(
      req.auth!,
      String(req.params.id),
      decision,
      reason
    );
    res.status(200).json({ success: true, data: { provider } });
  };

  reviewListing = (req: Request, res: Response): void => {
    const { decision, reason } = validateListingDecision(req.body);
    const listing = this.adminService.reviewListing(
      req.auth!,
      String(req.params.id),
      decision,
      reason
    );
    res.status(200).json({ success: true, data: { listing } });
  };

  toggleListingSuspension = (req: Request, res: Response): void => {
    const { reason, obj } = validateAdminReason(req.body, 'reason');
    if (typeof obj.suspend !== 'boolean') {
      throw new ValidationError('suspend boolean flag is required.');
    }
    const listing = this.adminService.toggleListingSuspension(
      req.auth!,
      String(req.params.id),
      obj.suspend,
      reason
    );
    res.status(200).json({ success: true, data: { listing } });
  };

  toggleUserSuspension = (req: Request, res: Response): void => {
    const { reason, obj } = validateAdminReason(req.body, 'reason');
    if (typeof obj.suspend !== 'boolean') {
      throw new ValidationError('suspend boolean flag is required.');
    }
    const user = this.adminService.toggleUserSuspension(
      req.auth!,
      String(req.params.id),
      obj.suspend,
      reason
    );
    res.status(200).json({ success: true, data: { user } });
  };

  resolveSupportCase = (req: Request, res: Response): void => {
    const { reason: notes } = validateAdminReason(req.body, 'notes');
    const supportCase = this.adminService.resolveSupportCase(
      req.auth!,
      String(req.params.id),
      notes
    );
    res.status(200).json({ success: true, data: { supportCase } });
  };

  reconcileBooking = (req: Request, res: Response): void => {
    const { reason, obj } = validateAdminReason(req.body, 'reason');
    const action = obj.action;
    if (action !== 'confirm' && action !== 'refund') {
      throw new ValidationError("action must be 'confirm' or 'refund'.");
    }
    const booking = this.adminService.reconcileBooking(
      req.auth!,
      String(req.params.id),
      action,
      reason
    );
    res.status(200).json({ success: true, data: { booking } });
  };

  listAuditEvents = (req: Request, res: Response): void => {
    const auditEvents = this.adminService.listAuditEvents(req.auth!);
    res.status(200).json({ success: true, data: { auditEvents } });
  };
}
