import { ParkEaseDatabase } from '../config/database.ts';
import {
  AvailabilityBlock,
  ListingApprovalStatus,
  ParkingListing,
  ProviderProfile,
  ProviderStatus,
} from '../models/types.ts';
import { IProviderListingRepository } from './interfaces.ts';

function toProviderProfile(row: Record<string, unknown> | undefined): ProviderProfile | null {
  if (!row) return null;
  return {
    id: String(row.id),
    userId: String(row.userId),
    businessName: String(row.businessName),
    ownerName: String(row.ownerName),
    contactPhone: String(row.contactPhone),
    contactEmail: String(row.contactEmail),
    facilityType: row.facilityType as ProviderProfile['facilityType'],
    status: row.status as ProviderStatus,
    submittedAt: String(row.submittedAt),
    reviewReason: row.reviewReason ? String(row.reviewReason) : undefined,
  };
}

function toListing(row: Record<string, unknown> | undefined): ParkingListing | null {
  if (!row) return null;
  return {
    id: String(row.id),
    refCode: String(row.refCode),
    providerId: String(row.providerId),
    providerName: String(row.providerName),
    name: String(row.name),
    area: String(row.area),
    address: String(row.address),
    city: String(row.city),
    landmark: String(row.landmark),
    distanceMeters: Number(row.distanceMeters),
    mapPosition: JSON.parse(String(row.mapPositionJson)),
    facilityKind: row.facilityKind as ParkingListing['facilityKind'],
    facilityLabel: String(row.facilityLabel),
    description: String(row.description),
    totalCapacity: Number(row.totalCapacity),
    pricePerHourInr: Number(row.pricePerHourInr),
    operatingHours: JSON.parse(String(row.operatingHoursJson)),
    supportedVehicles: JSON.parse(String(row.supportedVehiclesJson)),
    maxHeightMeters:
      row.maxHeightMeters !== null && row.maxHeightMeters !== undefined
        ? Number(row.maxHeightMeters)
        : undefined,
    cancellationCutoffHours: Number(row.cancellationCutoffHours),
    accessInstructions: String(row.accessInstructions),
    securityNotes: String(row.securityNotes),
    highlights: JSON.parse(String(row.highlightsJson)),
    imageUrl: String(row.imageUrl),
    approvalStatus: row.approvalStatus as ListingApprovalStatus,
    reviewReason: row.reviewReason ? String(row.reviewReason) : undefined,
    isActive: Boolean(row.isActive),
    instantConfirm: Boolean(row.instantConfirm),
    rating: Number(row.rating),
    reviewCount: Number(row.reviewCount),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

function toBlock(row: Record<string, unknown> | undefined): AvailabilityBlock | null {
  if (!row) return null;
  return {
    id: String(row.id),
    listingId: String(row.listingId),
    providerId: String(row.providerId),
    startIso: String(row.startIso),
    endIso: String(row.endIso),
    blockedSpaces: Number(row.blockedSpaces),
    reason: String(row.reason),
    createdAt: String(row.createdAt),
  };
}

export class ProviderListingRepository implements IProviderListingRepository {
  constructor(private readonly db: ParkEaseDatabase) {}

  async createProvider(profile: ProviderProfile): Promise<ProviderProfile> {
    this.db.sqlite
      .prepare(
        `INSERT INTO provider_profiles (id, userId, businessName, ownerName, contactPhone, contactEmail, facilityType, status, submittedAt, reviewReason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        profile.id,
        profile.userId,
        profile.businessName,
        profile.ownerName,
        profile.contactPhone,
        profile.contactEmail,
        profile.facilityType,
        profile.status,
        profile.submittedAt,
        profile.reviewReason ?? null
      );
    return profile;
  }

  async findProviderById(id: string): Promise<ProviderProfile | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM provider_profiles WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return toProviderProfile(row);
  }

  async findProviderByUserId(userId: string): Promise<ProviderProfile | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM provider_profiles WHERE userId = ?')
      .get(userId) as Record<string, unknown> | undefined;
    return toProviderProfile(row);
  }

  async listAllProvidersForAdmin(): Promise<ProviderProfile[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM provider_profiles ORDER BY submittedAt DESC')
      .all() as Record<string, unknown>[];
    return rows.map((r) => toProviderProfile(r)!);
  }

  async updateProviderStatusForAdmin(
    providerId: string,
    status: ProviderStatus,
    reviewReason: string
  ): Promise<ProviderProfile | null> {
    this.db.sqlite
      .prepare('UPDATE provider_profiles SET status = ?, reviewReason = ? WHERE id = ?')
      .run(status, reviewReason, providerId);
    return this.findProviderById(providerId);
  }

  async listApprovedActive(): Promise<ParkingListing[]> {
    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM parking_listings WHERE approvalStatus = 'approved' AND isActive = 1 ORDER BY distanceMeters ASC`
      )
      .all() as Record<string, unknown>[];
    return rows.map((r) => toListing(r)!);
  }

  async findApprovedActiveById(listingId: string): Promise<ParkingListing | null> {
    const row = this.db.sqlite
      .prepare(
        `SELECT * FROM parking_listings WHERE id = ? AND approvalStatus = 'approved' AND isActive = 1`
      )
      .get(listingId) as Record<string, unknown> | undefined;
    return toListing(row);
  }

  async listByTenant(providerId: string): Promise<ParkingListing[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM parking_listings WHERE providerId = ? ORDER BY createdAt DESC')
      .all(providerId) as Record<string, unknown>[];
    return rows.map((r) => toListing(r)!);
  }

  async findByIdInTenant(listingId: string, providerId: string): Promise<ParkingListing | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM parking_listings WHERE id = ? AND providerId = ?')
      .get(listingId, providerId) as Record<string, unknown> | undefined;
    return toListing(row);
  }

  async createListing(listing: ParkingListing): Promise<ParkingListing> {
    this.db.sqlite
      .prepare(
        `INSERT INTO parking_listings (
          id, refCode, providerId, providerName, name, area, address, city, landmark, distanceMeters,
          mapPositionJson, facilityKind, facilityLabel, description, totalCapacity, pricePerHourInr,
          operatingHoursJson, supportedVehiclesJson, maxHeightMeters, cancellationCutoffHours,
          accessInstructions, securityNotes, highlightsJson, imageUrl, approvalStatus, reviewReason,
          isActive, instantConfirm, rating, reviewCount, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        listing.id,
        listing.refCode,
        listing.providerId,
        listing.providerName,
        listing.name,
        listing.area,
        listing.address,
        listing.city,
        listing.landmark,
        listing.distanceMeters,
        JSON.stringify(listing.mapPosition),
        listing.facilityKind,
        listing.facilityLabel,
        listing.description,
        listing.totalCapacity,
        listing.pricePerHourInr,
        JSON.stringify(listing.operatingHours),
        JSON.stringify(listing.supportedVehicles),
        listing.maxHeightMeters ?? null,
        listing.cancellationCutoffHours,
        listing.accessInstructions,
        listing.securityNotes,
        JSON.stringify(listing.highlights),
        listing.imageUrl,
        listing.approvalStatus,
        listing.reviewReason ?? null,
        listing.isActive ? 1 : 0,
        listing.instantConfirm ? 1 : 0,
        listing.rating,
        listing.reviewCount,
        listing.createdAt,
        listing.updatedAt
      );
    return listing;
  }

  async updateListingInTenant(
    listingId: string,
    providerId: string,
    patch: Partial<ParkingListing>
  ): Promise<ParkingListing | null> {
    const existing = await this.findByIdInTenant(listingId, providerId);
    if (!existing) return null;
    const merged: ParkingListing = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.db.sqlite
      .prepare(
        `UPDATE parking_listings
         SET name = ?, totalCapacity = ?, pricePerHourInr = ?, operatingHoursJson = ?,
             accessInstructions = ?, securityNotes = ?, approvalStatus = ?, isActive = ?, updatedAt = ?
         WHERE id = ? AND providerId = ?`
      )
      .run(
        merged.name,
        merged.totalCapacity,
        merged.pricePerHourInr,
        JSON.stringify(merged.operatingHours),
        merged.accessInstructions,
        merged.securityNotes,
        merged.approvalStatus,
        merged.isActive ? 1 : 0,
        merged.updatedAt,
        listingId,
        providerId
      );
    return this.findByIdInTenant(listingId, providerId);
  }

  async listAllForAdmin(): Promise<ParkingListing[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM parking_listings ORDER BY createdAt DESC')
      .all() as Record<string, unknown>[];
    return rows.map((r) => toListing(r)!);
  }

  async findByIdForAdmin(listingId: string): Promise<ParkingListing | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM parking_listings WHERE id = ?')
      .get(listingId) as Record<string, unknown> | undefined;
    return toListing(row);
  }

  async searchForAdmin(query: string): Promise<ParkingListing[]> {
    const q = `%${query.trim().toLowerCase()}%`;
    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM parking_listings WHERE LOWER(name) LIKE ? OR LOWER(refCode) LIKE ? OR LOWER(area) LIKE ? OR LOWER(providerName) LIKE ? ORDER BY createdAt DESC`
      )
      .all(q, q, q, q) as Record<string, unknown>[];
    return rows.map((r) => toListing(r)!);
  }

  async updateListingStatusForAdmin(
    listingId: string,
    approvalStatus: ListingApprovalStatus,
    isActive: boolean,
    reviewReason: string
  ): Promise<ParkingListing | null> {
    this.db.sqlite
      .prepare(
        'UPDATE parking_listings SET approvalStatus = ?, isActive = ?, reviewReason = ?, updatedAt = ? WHERE id = ?'
      )
      .run(approvalStatus, isActive ? 1 : 0, reviewReason, new Date().toISOString(), listingId);
    return this.findByIdForAdmin(listingId);
  }

  async updateListingRating(listingId: string, rating: number, reviewCount: number): Promise<void> {
    this.db.sqlite
      .prepare('UPDATE parking_listings SET rating = ?, reviewCount = ?, updatedAt = ? WHERE id = ?')
      .run(rating, reviewCount, new Date().toISOString(), listingId);
  }

  async listBlocksForListing(listingId: string): Promise<AvailabilityBlock[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM availability_blocks WHERE listingId = ? ORDER BY createdAt DESC')
      .all(listingId) as Record<string, unknown>[];
    return rows.map((r) => toBlock(r)!);
  }

  async listBlocksForListings(listingIds: string[]): Promise<AvailabilityBlock[]> {
    if (listingIds.length === 0) return [];
    const placeholders = listingIds.map(() => '?').join(',');
    const rows = this.db.sqlite
      .prepare(`SELECT * FROM availability_blocks WHERE listingId IN (${placeholders})`)
      .all(...listingIds) as Record<string, unknown>[];
    return rows.map((r) => toBlock(r)!);
  }

  async listBlocksByTenant(providerId: string): Promise<AvailabilityBlock[]> {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM availability_blocks WHERE providerId = ? ORDER BY createdAt DESC')
      .all(providerId) as Record<string, unknown>[];
    return rows.map((r) => toBlock(r)!);
  }

  async createBlock(block: AvailabilityBlock): Promise<AvailabilityBlock> {
    this.db.sqlite
      .prepare(
        `INSERT INTO availability_blocks (id, listingId, providerId, startIso, endIso, blockedSpaces, reason, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        block.id,
        block.listingId,
        block.providerId,
        block.startIso,
        block.endIso,
        block.blockedSpaces,
        block.reason,
        block.createdAt
      );
    return block;
  }

  async deleteBlockInTenant(blockId: string, providerId: string): Promise<boolean> {
    const res = this.db.sqlite
      .prepare('DELETE FROM availability_blocks WHERE id = ? AND providerId = ?')
      .run(blockId, providerId);
    return Number(res.changes) > 0;
  }
}
