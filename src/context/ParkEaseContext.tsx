import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AppRoute,
  AuditEvent,
  AvailabilityBlock,
  Booking,
  ListingApprovalStatus,
  ParkingListing,
  PaymentMethod,
  ProviderProfile,
  Review,
  SavedVehicle,
  SearchFilters,
  SimulatedGatewayMode,
  SupportCase,
  SupportCategory,
  UserAccount,
  UserRole,
  VehicleType,
} from '../types/parkease';
import {
  getDefaultWindow,
  SEED_AUDIT_EVENTS,
  SEED_BLOCKS,
  SEED_BOOKINGS,
  SEED_LISTINGS,
  SEED_PROVIDERS,
  SEED_REVIEWS,
  SEED_SUPPORT_CASES,
  SEED_USERS,
  SEED_VEHICLES,
} from '../data/seedData';
import {
  computeListingAvailability,
  computePriceBreakdown,
  evaluateCancellationEligibility,
  validateIndianRegNumber,
} from '../utils/availability';

const STORAGE_KEY = 'parkease_state_v1';

interface PersistedState {
  users: UserAccount[];
  providers: ProviderProfile[];
  listings: ParkingListing[];
  blocks: AvailabilityBlock[];
  vehicles: SavedVehicle[];
  bookings: Booking[];
  reviews: Review[];
  supportCases: SupportCase[];
  auditEvents: AuditEvent[];
  currentUserId: string | null;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && Array.isArray(parsed.listings) && parsed.listings.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback cleanly to seed state
  }
  return {
    users: SEED_USERS,
    providers: SEED_PROVIDERS,
    listings: SEED_LISTINGS,
    blocks: SEED_BLOCKS,
    vehicles: SEED_VEHICLES,
    bookings: SEED_BOOKINGS,
    reviews: SEED_REVIEWS,
    supportCases: SEED_SUPPORT_CASES,
    auditEvents: SEED_AUDIT_EVENTS,
    currentUserId: 'usr_cust_1',
  };
}

interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface ParkEaseContextValue {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  currentUser: UserAccount | null;
  currentRole: UserRole;
  currentProviderProfile: ProviderProfile | null;
  users: UserAccount[];
  providers: ProviderProfile[];
  listings: ParkingListing[];
  blocks: AvailabilityBlock[];
  vehicles: SavedVehicle[];
  bookings: Booking[];
  reviews: Review[];
  supportCases: SupportCase[];
  auditEvents: AuditEvent[];
  filters: SearchFilters;
  setFilters: React.Dispatch<React.SetStateAction<SearchFilters>>;
  activeCheckoutBookingId: string | null;
  setActiveCheckoutBookingId: (id: string | null) => void;
  // Auth
  signInWithCredentials: (email: string, password: string) => ActionResult<UserAccount>;
  quickSwitchUser: (role: 'visitor' | 'customer' | 'provider' | 'admin') => void;
  registerCustomer: (name: string, email: string, phone: string, password: string) => ActionResult<UserAccount>;
  registerProvider: (payload: {
    ownerName: string;
    businessName: string;
    email: string;
    phone: string;
    facilityType: 'commercial' | 'residential';
    password: string;
  }) => ActionResult<UserAccount>;
  signOut: () => void;
  updateCustomerProfile: (name: string, phone: string) => ActionResult;
  addSavedVehicle: (type: VehicleType, registrationNumber: string, nickname: string) => ActionResult;
  removeSavedVehicle: (id: string) => void;
  // Booking & Checkout
  createHoldBooking: (params: {
    listingId: string;
    arrivalIso: string;
    departureIso: string;
    vehicleType: VehicleType;
    vehicleReg?: string;
    idempotencyKey?: string;
  }) => Promise<ActionResult<Booking>>;
  processCheckoutPayment: (params: {
    bookingId: string;
    vehicleReg: string;
    paymentMethod: PaymentMethod;
    acceptedPolicy: boolean;
    gatewayMode: SimulatedGatewayMode;
  }) => Promise<ActionResult<Booking>>;
  cancelBooking: (bookingId: string, reason: string) => Promise<ActionResult<Booking>>;
  createSupportCase: (params: {
    bookingReference?: string;
    listingId?: string;
    category: SupportCategory;
    message: string;
  }) => ActionResult<SupportCase>;
  addReview: (listingId: string, bookingId: string, rating: number, comment: string) => ActionResult;
  // Provider Operations
  createProviderListing: (payload: {
    name: string;
    area: string;
    address: string;
    landmark: string;
    totalCapacity: number;
    pricePerHourInr: number;
    openHour: number;
    closeHour: number;
    openLabel: string;
    supportedVehicles: VehicleType[];
    accessInstructions: string;
    securityNotes: string;
    facilityKind: ParkingListing['facilityKind'];
    facilityLabel: string;
  }) => ActionResult<ParkingListing>;
  updateProviderListing: (
    listingId: string,
    updates: Partial<
      Pick<
        ParkingListing,
        | 'name'
        | 'pricePerHourInr'
        | 'totalCapacity'
        | 'accessInstructions'
        | 'securityNotes'
        | 'isActive'
        | 'operatingHours'
      >
    >
  ) => ActionResult;
  createAvailabilityBlock: (payload: {
    listingId: string;
    startIso: string;
    endIso: string;
    blockedSpaces: number;
    reason: string;
  }) => ActionResult;
  removeAvailabilityBlock: (blockId: string) => void;
  updateProviderBookingStatus: (bookingId: string, nextStatus: 'in_progress' | 'completed') => ActionResult;
  // Admin Operations
  reviewListing: (
    listingId: string,
    decision: Extract<ListingApprovalStatus, 'approved' | 'rejected' | 'changes_requested'>,
    reason: string
  ) => ActionResult;
  reviewProviderApplication: (
    providerId: string,
    decision: 'approved' | 'rejected',
    reason: string
  ) => ActionResult;
  toggleListingSuspension: (listingId: string, suspend: boolean, reason: string) => ActionResult;
  toggleUserSuspension: (userId: string, suspend: boolean, reason: string) => ActionResult;
  resolveSupportCase: (caseId: string, notes: string) => ActionResult;
  reconcileBookingPayment: (bookingId: string, action: 'confirm' | 'refund', reason: string) => ActionResult;
  resetDemoState: () => void;
}

const ParkEaseContext = createContext<ParkEaseContextValue | null>(null);

export const ParkEaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [route, setRoute] = useState<AppRoute>({ page: 'search' });
  const [activeCheckoutBookingId, setActiveCheckoutBookingId] = useState<string | null>(null);

  const defaultWin = useMemo(() => getDefaultWindow(), []);
  const [filters, setFilters] = useState<SearchFilters>({
    query: 'Indiranagar, Bengaluru',
    area: 'All',
    arrivalIso: defaultWin.arrivalIso,
    departureIso: defaultWin.departureIso,
    vehicleType: 'sedan',
    maxPriceInr: null,
    onlyCovered: false,
    sortBy: 'recommended',
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota issues
    }
  }, [state]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId]
  );

  const currentRole: UserRole = currentUser ? currentUser.role : 'visitor';

  const currentProviderProfile = useMemo(() => {
    if (!currentUser?.providerId) return null;
    return state.providers.find((p) => p.id === currentUser.providerId) ?? null;
  }, [currentUser, state.providers]);

  const navigate = (next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const makeAuditEvent = (
    actor: UserAccount,
    action: string,
    target: string,
    reason: string
  ): AuditEvent => ({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    target,
    reason,
    correlationId: `corr_${Math.random().toString(36).slice(2, 9)}`,
  });

  const signInWithCredentials = (email: string, password: string): ActionResult<UserAccount> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password.trim()) {
      return { ok: false, error: 'Enter both email address and password.' };
    }
    const found = state.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!found) {
      return { ok: false, error: 'Invalid credentials. Check your email or use a quick role switcher below.' };
    }
    if (found.status === 'suspended') {
      return { ok: false, error: 'This account is suspended. Contact platform support.' };
    }
    setState((prev) => ({ ...prev, currentUserId: found.id }));
    return { ok: true, data: found };
  };

  const quickSwitchUser = (role: 'visitor' | 'customer' | 'provider' | 'admin') => {
    if (role === 'visitor') {
      setState((prev) => ({ ...prev, currentUserId: null }));
      return;
    }
    const match = state.users.find((u) => u.role === role && u.status === 'active');
    if (match) {
      setState((prev) => ({ ...prev, currentUserId: match.id }));
    }
  };

  const registerCustomer = (
    name: string,
    email: string,
    phone: string,
    password: string
  ): ActionResult<UserAccount> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!name.trim() || !cleanEmail || !phone.trim() || password.length < 6) {
      return { ok: false, error: 'All fields are required and password must be at least 6 characters.' };
    }
    if (state.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: 'An account with this email already exists.' };
    }
    const newUser: UserAccount = {
      id: `usr_${Date.now()}`,
      name: name.trim(),
      email: cleanEmail,
      phone: phone.trim(),
      role: 'customer',
      status: 'active',
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      currentUserId: newUser.id,
    }));
    return { ok: true, data: newUser };
  };

  const registerProvider = (payload: {
    ownerName: string;
    businessName: string;
    email: string;
    phone: string;
    facilityType: 'commercial' | 'residential';
    password: string;
  }): ActionResult<UserAccount> => {
    const cleanEmail = payload.email.trim().toLowerCase();
    if (
      !payload.ownerName.trim() ||
      !payload.businessName.trim() ||
      !cleanEmail ||
      !payload.phone.trim() ||
      payload.password.length < 6
    ) {
      return { ok: false, error: 'Complete all provider and facility owner fields (password min 6 chars).' };
    }
    if (state.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: 'An account with this email already exists.' };
    }
    const providerId = `prov_${Date.now()}`;
    const userId = `usr_${Date.now()}`;
    const newUser: UserAccount = {
      id: userId,
      name: payload.ownerName.trim(),
      email: cleanEmail,
      phone: payload.phone.trim(),
      role: 'provider',
      status: 'active',
      providerId,
    };
    const newProfile: ProviderProfile = {
      id: providerId,
      userId,
      businessName: payload.businessName.trim(),
      ownerName: payload.ownerName.trim(),
      contactPhone: payload.phone.trim(),
      contactEmail: cleanEmail,
      facilityType: payload.facilityType,
      status: 'pending',
      submittedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      providers: [newProfile, ...prev.providers],
      currentUserId: userId,
    }));
    return { ok: true, data: newUser };
  };

  const signOut = () => {
    setState((prev) => ({ ...prev, currentUserId: null }));
    setRoute({ page: 'search' });
  };

  const updateCustomerProfile = (name: string, phone: string): ActionResult => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    if (!name.trim() || !phone.trim()) {
      return { ok: false, error: 'Name and phone number cannot be empty.' };
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, name: name.trim(), phone: phone.trim() } : u
      ),
    }));
    return { ok: true };
  };

  const addSavedVehicle = (
    type: VehicleType,
    registrationNumber: string,
    nickname: string
  ): ActionResult => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    if (!validateIndianRegNumber(registrationNumber)) {
      return { ok: false, error: 'Enter a valid registration number (e.g. KA 03 MG 4821).' };
    }
    const newVehicle: SavedVehicle = {
      id: `veh_${Date.now()}`,
      customerId: currentUser.id,
      type,
      registrationNumber: registrationNumber.trim().toUpperCase(),
      nickname: nickname.trim() || 'Saved Vehicle',
    };
    setState((prev) => ({
      ...prev,
      vehicles: [...prev.vehicles, newVehicle],
    }));
    return { ok: true };
  };

  const removeSavedVehicle = (id: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.filter((v) => !(v.id === id && v.customerId === currentUser.id)),
    }));
  };

  const createHoldBooking: ParkEaseContextValue['createHoldBooking'] = async ({
    listingId,
    arrivalIso,
    departureIso,
    vehicleType,
    vehicleReg,
    idempotencyKey,
  }) => {
    await new Promise((r) => setTimeout(r, 260));

    if (!currentUser || currentUser.role !== 'customer') {
      return { ok: false, error: 'Please sign in as a Driver / Customer to reserve a parking space.' };
    }

    const listing = state.listings.find((l) => l.id === listingId);
    if (!listing || listing.approvalStatus !== 'approved' || !listing.isActive) {
      return { ok: false, error: 'This parking listing is currently unavailable for booking.' };
    }

    if (!listing.supportedVehicles.includes(vehicleType)) {
      return { ok: false, error: 'Selected vehicle type is not supported at this facility.' };
    }

    const key = idempotencyKey || `idem_${currentUser.id}_${listingId}_${arrivalIso}_${departureIso}_${vehicleType}`;
    const existing = state.bookings.find(
      (b) =>
        b.customerId === currentUser.id &&
        b.idempotencyKey === key &&
        (b.status === 'held' || b.status === 'payment_pending')
    );
    if (existing) {
      setActiveCheckoutBookingId(existing.id);
      return { ok: true, data: existing };
    }

    const avail = computeListingAvailability(listing, arrivalIso, departureIso, state.bookings, state.blocks);
    if (!avail.validWindow) {
      return { ok: false, error: avail.windowError || 'Invalid time window.' };
    }
    if (avail.availableSpaces <= 0) {
      return {
        ok: false,
        error: 'Availability changed: the final space for this time window was just reserved or blocked.',
      };
    }

    const breakdown = computePriceBreakdown(listing, arrivalIso, departureIso);
    const defaultVeh = state.vehicles.find((v) => v.customerId === currentUser.id && v.type === vehicleType);
    const regToUse = vehicleReg || defaultVeh?.registrationNumber || 'KA 03 MG 4821';
    const holdExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const refDigits = Math.floor(8500 + Math.random() * 1400);

    const newBooking: Booking = {
      id: `bk_${Date.now()}`,
      reference: `PK-2026-${refDigits}`,
      customerId: currentUser.id,
      customerName: currentUser.name,
      listingId: listing.id,
      providerId: listing.providerId,
      listingName: listing.name,
      listingArea: listing.area,
      listingAddress: listing.address,
      listingImageUrl: listing.imageUrl,
      vehicleType,
      vehicleReg: regToUse,
      startIso: arrivalIso,
      endIso: departureIso,
      durationHours: breakdown.durationHours,
      hourlyRate: breakdown.hourlyRate,
      baseAmount: breakdown.baseAmount,
      platformFee: breakdown.platformFee,
      gstAmount: breakdown.gstAmount,
      totalAmount: breakdown.totalAmount,
      cancellationPolicyText: breakdown.cancellationPolicyText,
      cancellationCutoffHours: listing.cancellationCutoffHours,
      accessInstructions: listing.accessInstructions,
      status: 'held',
      paymentStatus: 'pending',
      paymentMethod: 'upi',
      paymentReference: `PAY-INIT-${refDigits}`,
      idempotencyKey: key,
      holdExpiresAt,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      bookings: [newBooking, ...prev.bookings],
    }));
    setActiveCheckoutBookingId(newBooking.id);
    return { ok: true, data: newBooking };
  };

  const processCheckoutPayment: ParkEaseContextValue['processCheckoutPayment'] = async ({
    bookingId,
    vehicleReg,
    paymentMethod,
    acceptedPolicy,
    gatewayMode,
  }) => {
    await new Promise((r) => setTimeout(r, 420));

    if (!currentUser) {
      return { ok: false, error: 'Session expired. Sign in again to complete payment.' };
    }
    if (!acceptedPolicy) {
      return { ok: false, error: 'Please accept the cancellation policy before proceeding.' };
    }
    if (!validateIndianRegNumber(vehicleReg)) {
      return { ok: false, error: 'Enter a valid vehicle registration number (e.g. KA 03 MG 4821).' };
    }

    const booking = state.bookings.find((b) => b.id === bookingId && b.customerId === currentUser.id);
    if (!booking) {
      return { ok: false, error: 'Reservation hold not found.' };
    }

    if (booking.status === 'confirmed' && booking.paymentStatus === 'paid') {
      // Idempotent retry safety
      return { ok: true, data: booking };
    }

    const listing = state.listings.find((l) => l.id === booking.listingId);
    if (!listing || listing.approvalStatus !== 'approved' || !listing.isActive) {
      return { ok: false, error: 'This listing was suspended or deactivated during checkout.' };
    }

    const payRef = `PAY-${paymentMethod === 'upi' ? 'UPI' : 'CRD'}-${Math.floor(100000 + Math.random() * 899999)}`;
    const cleanReg = vehicleReg.trim().toUpperCase();

    if (gatewayMode === 'gateway_failed') {
      const updated: Booking = {
        ...booking,
        vehicleReg: cleanReg,
        paymentMethod,
        paymentReference: payRef,
        status: 'payment_failed',
        paymentStatus: 'failed',
      };
      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === bookingId ? updated : b)),
      }));
      return {
        ok: false,
        error: 'Payment gateway declined or timed out. Your hold was released; no amount was charged.',
        data: updated,
      };
    }

    if (gatewayMode === 'gateway_pending') {
      const updated: Booking = {
        ...booking,
        vehicleReg: cleanReg,
        paymentMethod,
        paymentReference: payRef,
        status: 'payment_pending',
        paymentStatus: 'pending',
      };
      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === bookingId ? updated : b)),
      }));
      return { ok: true, data: updated };
    }

    if (gatewayMode === 'paid_conflict') {
      // Simulate PRD Flow 3: Payment succeeded at gateway, but confirmation failed / needs reconciliation
      const updated: Booking = {
        ...booking,
        vehicleReg: cleanReg,
        paymentMethod,
        paymentReference: payRef,
        status: 'reconciliation_required',
        paymentStatus: 'paid',
      };
      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === bookingId ? updated : b)),
      }));
      return { ok: true, data: updated };
    }

    // Re-verify atomic capacity before confirming
    const avail = computeListingAvailability(
      listing,
      booking.startIso,
      booking.endIso,
      state.bookings,
      state.blocks,
      booking.id
    );
    if (!avail.validWindow || avail.availableSpaces <= 0) {
      const updated: Booking = {
        ...booking,
        vehicleReg: cleanReg,
        paymentMethod,
        paymentReference: payRef,
        status: 'reconciliation_required',
        paymentStatus: 'paid',
      };
      setState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === bookingId ? updated : b)),
      }));
      return {
        ok: false,
        error: 'Capacity changed before confirmation. Marked for operations reconciliation without charging twice.',
        data: updated,
      };
    }

    const confirmed: Booking = {
      ...booking,
      vehicleReg: cleanReg,
      paymentMethod,
      paymentReference: payRef,
      status: 'confirmed',
      paymentStatus: 'paid',
      accessInstructions: `${listing.accessInstructions} Quote reference ${booking.reference} at entry.`,
    };

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === bookingId ? confirmed : b)),
    }));
    return { ok: true, data: confirmed };
  };

  const cancelBooking: ParkEaseContextValue['cancelBooking'] = async (bookingId, reason) => {
    await new Promise((r) => setTimeout(r, 250));
    if (!currentUser) return { ok: false, error: 'Sign in required.' };

    const booking = state.bookings.find((b) => b.id === bookingId && b.customerId === currentUser.id);
    if (!booking) return { ok: false, error: 'Booking not found.' };
    if (booking.status !== 'confirmed' && booking.status !== 'held' && booking.status !== 'payment_pending') {
      return { ok: false, error: 'This booking cannot be cancelled in its current state.' };
    }

    const evalRes = evaluateCancellationEligibility(booking);
    const updated: Booking = {
      ...booking,
      status: 'cancelled',
      paymentStatus:
        booking.paymentStatus === 'paid' && evalRes.eligibleForRefund ? 'refunded' : booking.paymentStatus,
      cancelledAt: new Date().toISOString(),
      cancelledBy: currentUser.name,
      cancellationReason: reason.trim() || 'Cancelled by customer',
      refundEligibility:
        booking.paymentStatus === 'paid'
          ? evalRes.eligibleForRefund
            ? `Full refund ₹${booking.totalAmount.toFixed(2)} initiated via ${booking.paymentMethod.toUpperCase()}`
            : 'No refund — cancelled after policy cutoff'
          : 'No payment captured',
    };

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === bookingId ? updated : b)),
    }));
    return { ok: true, data: updated };
  };

  const createSupportCase: ParkEaseContextValue['createSupportCase'] = ({
    bookingReference,
    listingId,
    category,
    message,
  }) => {
    if (!currentUser) return { ok: false, error: 'Sign in required to submit a support report.' };
    if (!message.trim()) return { ok: false, error: 'Describe the issue before submitting.' };

    const trackingRef = `SUP-2026-${Math.floor(310 + Math.random() * 680)}`;
    const newCase: SupportCase = {
      id: `sup_${Date.now()}`,
      trackingRef,
      bookingReference,
      listingId,
      reporterId: currentUser.id,
      reporterName: currentUser.name,
      category,
      message: message.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      supportCases: [newCase, ...prev.supportCases],
    }));
    return { ok: true, data: newCase };
  };

  const addReview: ParkEaseContextValue['addReview'] = (listingId, bookingId, rating, comment) => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    if (!comment.trim()) return { ok: false, error: 'Please write a brief review comment.' };
    const newRev: Review = {
      id: `rev_${Date.now()}`,
      listingId,
      bookingId,
      customerName: currentUser.name,
      rating,
      comment: comment.trim(),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      reviews: [newRev, ...prev.reviews],
      listings: prev.listings.map((l) =>
        l.id === listingId
          ? {
              ...l,
              reviewCount: l.reviewCount + 1,
              rating: Number((((l.rating * l.reviewCount) + rating) / (l.reviewCount + 1)).toFixed(1)),
            }
          : l
      ),
    }));
    return { ok: true };
  };

  const createProviderListing: ParkEaseContextValue['createProviderListing'] = (payload) => {
    if (!currentUser || currentUser.role !== 'provider' || !currentUser.providerId) {
      return { ok: false, error: 'Provider authorization required.' };
    }
    if (!payload.name.trim() || !payload.address.trim() || !payload.accessInstructions.trim()) {
      return { ok: false, error: 'Name, address, and access instructions are required.' };
    }
    if (payload.totalCapacity <= 0 || !Number.isInteger(payload.totalCapacity)) {
      return { ok: false, error: 'Bookable capacity must be a positive whole number.' };
    }
    if (payload.pricePerHourInr <= 0) {
      return { ok: false, error: 'Hourly price must be greater than ₹0.' };
    }
    if (payload.supportedVehicles.length === 0) {
      return { ok: false, error: 'Select at least one supported vehicle category.' };
    }
    if (payload.openHour >= payload.closeHour) {
      return { ok: false, error: 'Closing hour must be after opening hour.' };
    }

    const providerName = currentProviderProfile?.businessName || currentUser.name;
    const refCode = `LST-${Math.floor(2100 + Math.random() * 899)}`;
    const newListing: ParkingListing = {
      id: `lst_${Date.now()}`,
      refCode,
      providerId: currentUser.providerId,
      providerName,
      name: payload.name.trim(),
      area: payload.area,
      address: payload.address.trim(),
      city: 'Bengaluru',
      landmark: payload.landmark.trim() || payload.area,
      distanceMeters: 350,
      mapPosition: { x: 40 + Math.round(Math.random() * 35), y: 35 + Math.round(Math.random() * 35) },
      facilityKind: payload.facilityKind,
      facilityLabel: payload.facilityLabel,
      description: `${payload.facilityLabel} facility managed by ${providerName}.`,
      totalCapacity: payload.totalCapacity,
      pricePerHourInr: payload.pricePerHourInr,
      operatingHours: {
        openHour: payload.openHour,
        closeHour: payload.closeHour,
        label: payload.openLabel,
      },
      supportedVehicles: payload.supportedVehicles,
      cancellationCutoffHours: 1,
      accessInstructions: payload.accessInstructions.trim(),
      securityNotes:
        payload.securityNotes.trim() ||
        'Facility rules managed by provider. ParkEase does not guarantee vehicle safety or insurance.',
      highlights: [payload.facilityLabel, `${payload.totalCapacity} bays`],
      imageUrl: '/src/assets/images/lot_indiranagar_plaza_1796286965953.jpg',
      approvalStatus: 'pending_review',
      isActive: false,
      instantConfirm: true,
      rating: 0,
      reviewCount: 0,
    };

    setState((prev) => ({
      ...prev,
      listings: [newListing, ...prev.listings],
    }));
    return { ok: true, data: newListing };
  };

  const updateProviderListing: ParkEaseContextValue['updateProviderListing'] = (listingId, updates) => {
    if (!currentUser || currentUser.role !== 'provider' || !currentUser.providerId) {
      return { ok: false, error: 'Provider authorization required.' };
    }
    const existing = state.listings.find(
      (l) => l.id === listingId && l.providerId === currentUser.providerId
    );
    if (!existing) {
      return { ok: false, error: 'Listing not found in your provider tenant scope.' };
    }

    if (updates.totalCapacity !== undefined) {
      if (updates.totalCapacity <= 0 || !Number.isInteger(updates.totalCapacity)) {
        return { ok: false, error: 'Capacity must be a positive integer.' };
      }
      const activeCommitted = state.bookings.filter(
        (b) =>
          b.listingId === listingId &&
          (b.status === 'confirmed' || b.status === 'in_progress' || b.status === 'held')
      ).length;
      if (updates.totalCapacity < activeCommitted) {
        return {
          ok: false,
          error: `Capacity cannot fall below ${activeCommitted} currently committed booking(s).`,
        };
      }
    }

    if (updates.pricePerHourInr !== undefined && updates.pricePerHourInr <= 0) {
      return { ok: false, error: 'Hourly price must be greater than ₹0.' };
    }

    const materialChange =
      (updates.name !== undefined && updates.name !== existing.name) ||
      (updates.accessInstructions !== undefined &&
        updates.accessInstructions !== existing.accessInstructions);

    setState((prev) => ({
      ...prev,
      listings: prev.listings.map((l) =>
        l.id === listingId
          ? {
              ...l,
              ...updates,
              approvalStatus:
                materialChange && l.approvalStatus === 'approved' ? 'pending_review' : l.approvalStatus,
            }
          : l
      ),
    }));
    return { ok: true };
  };

  const createAvailabilityBlock: ParkEaseContextValue['createAvailabilityBlock'] = ({
    listingId,
    startIso,
    endIso,
    blockedSpaces,
    reason,
  }) => {
    if (!currentUser || currentUser.role !== 'provider' || !currentUser.providerId) {
      return { ok: false, error: 'Provider authorization required.' };
    }
    const listing = state.listings.find(
      (l) => l.id === listingId && l.providerId === currentUser.providerId
    );
    if (!listing) return { ok: false, error: 'Listing not found in your provider scope.' };

    if (blockedSpaces <= 0) return { ok: false, error: 'Blocked spaces must be at least 1.' };

    const avail = computeListingAvailability(listing, startIso, endIso, state.bookings, state.blocks);
    if (!avail.validWindow) {
      return { ok: false, error: avail.windowError || 'Invalid block window.' };
    }
    if (blockedSpaces > avail.availableSpaces) {
      return {
        ok: false,
        error: `Cannot block ${blockedSpaces} spaces: only ${avail.availableSpaces} unbooked space(s) remain in that window (committed bookings cannot be overwritten).`,
      };
    }

    const newBlock: AvailabilityBlock = {
      id: `blk_${Date.now()}`,
      listingId,
      providerId: currentUser.providerId,
      startIso,
      endIso,
      blockedSpaces,
      reason: reason.trim() || 'Provider maintenance block',
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      blocks: [newBlock, ...prev.blocks],
    }));
    return { ok: true };
  };

  const removeAvailabilityBlock = (blockId: string) => {
    if (!currentUser?.providerId) return;
    setState((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => !(b.id === blockId && b.providerId === currentUser.providerId)),
    }));
  };

  const updateProviderBookingStatus: ParkEaseContextValue['updateProviderBookingStatus'] = (
    bookingId,
    nextStatus
  ) => {
    if (!currentUser || currentUser.role !== 'provider' || !currentUser.providerId) {
      return { ok: false, error: 'Provider authorization required.' };
    }
    const booking = state.bookings.find(
      (b) => b.id === bookingId && b.providerId === currentUser.providerId
    );
    if (!booking) return { ok: false, error: 'Booking not found in your provider scope.' };

    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => {
        if (b.id !== bookingId) return b;
        if (nextStatus === 'in_progress') {
          return { ...b, status: 'in_progress', checkInAt: nowIso, checkInActor: currentUser.name };
        }
        return {
          ...b,
          status: 'completed',
          checkInAt: b.checkInAt || nowIso,
          checkInActor: b.checkInActor || currentUser.name,
          completedAt: nowIso,
          completedActor: currentUser.name,
        };
      }),
    }));
    return { ok: true };
  };

  const reviewListing: ParkEaseContextValue['reviewListing'] = (listingId, decision, reason) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'Admin authorization required.' };
    }
    if (!reason.trim()) {
      return { ok: false, error: 'A review reason is mandatory for audit compliance.' };
    }
    const listing = state.listings.find((l) => l.id === listingId);
    if (!listing) return { ok: false, error: 'Listing not found.' };

    const audit = makeAuditEvent(
      currentUser,
      `listing.${decision}`,
      `${listing.refCode} (${listing.name})`,
      reason.trim()
    );

    setState((prev) => ({
      ...prev,
      listings: prev.listings.map((l) =>
        l.id === listingId
          ? {
              ...l,
              approvalStatus: decision,
              reviewReason: reason.trim(),
              isActive: decision === 'approved',
            }
          : l
      ),
      auditEvents: [audit, ...prev.auditEvents],
    }));
    return { ok: true };
  };

  const reviewProviderApplication: ParkEaseContextValue['reviewProviderApplication'] = (
    providerId,
    decision,
    reason
  ) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'Admin authorization required.' };
    }
    if (!reason.trim()) {
      return { ok: false, error: 'Enter a review reason.' };
    }
    const prov = state.providers.find((p) => p.id === providerId);
    if (!prov) return { ok: false, error: 'Provider profile not found.' };

    const audit = makeAuditEvent(
      currentUser,
      `provider.${decision}`,
      `${prov.businessName} (${prov.ownerName})`,
      reason.trim()
    );

    setState((prev) => ({
      ...prev,
      providers: prev.providers.map((p) =>
        p.id === providerId ? { ...p, status: decision, reviewReason: reason.trim() } : p
      ),
      auditEvents: [audit, ...prev.auditEvents],
    }));
    return { ok: true };
  };

  const toggleListingSuspension: ParkEaseContextValue['toggleListingSuspension'] = (
    listingId,
    suspend,
    reason
  ) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'Admin authorization required.' };
    }
    if (!reason.trim()) {
      return { ok: false, error: 'A recorded reason is required to suspend or reactivate a listing.' };
    }
    const listing = state.listings.find((l) => l.id === listingId);
    if (!listing) return { ok: false, error: 'Listing not found.' };

    const audit = makeAuditEvent(
      currentUser,
      suspend ? 'listing.suspended' : 'listing.reactivated',
      `${listing.refCode} (${listing.name})`,
      reason.trim()
    );

    setState((prev) => ({
      ...prev,
      listings: prev.listings.map((l) =>
        l.id === listingId
          ? {
              ...l,
              approvalStatus: suspend ? 'suspended' : 'approved',
              isActive: !suspend,
              reviewReason: reason.trim(),
            }
          : l
      ),
      auditEvents: [audit, ...prev.auditEvents],
    }));
    return { ok: true };
  };

  const toggleUserSuspension: ParkEaseContextValue['toggleUserSuspension'] = (
    userId,
    suspend,
    reason
  ) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'Admin authorization required.' };
    }
    if (!reason.trim()) {
      return { ok: false, error: 'A recorded reason is required.' };
    }
    const targetUser = state.users.find((u) => u.id === userId);
    if (!targetUser) return { ok: false, error: 'User not found.' };

    const audit = makeAuditEvent(
      currentUser,
      suspend ? 'user.suspended' : 'user.reactivated',
      `${targetUser.email} (${targetUser.role})`,
      reason.trim()
    );

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, status: suspend ? 'suspended' : 'active' } : u
      ),
      auditEvents: [audit, ...prev.auditEvents],
    }));
    return { ok: true };
  };

  const resolveSupportCase: ParkEaseContextValue['resolveSupportCase'] = (caseId, notes) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'Admin authorization required.' };
    }
    if (!notes.trim()) {
      return { ok: false, error: 'Enter resolution notes before closing the case.' };
    }
    const sc = state.supportCases.find((c) => c.id === caseId);
    if (!sc) return { ok: false, error: 'Support case not found.' };

    const audit = makeAuditEvent(
      currentUser,
      'support_case.resolved',
      sc.trackingRef,
      notes.trim()
    );

    setState((prev) => ({
      ...prev,
      supportCases: prev.supportCases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              status: 'resolved',
              resolutionNotes: notes.trim(),
              assignedTo: currentUser.name,
              updatedAt: new Date().toISOString(),
            }
          : c
      ),
      auditEvents: [audit, ...prev.auditEvents],
    }));
    return { ok: true };
  };

  const reconcileBookingPayment: ParkEaseContextValue['reconcileBookingPayment'] = (
    bookingId,
    action,
    reason
  ) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'Admin authorization required.' };
    }
    if (!reason.trim()) return { ok: false, error: 'Audit reason is required.' };
    const bk = state.bookings.find((b) => b.id === bookingId);
    if (!bk) return { ok: false, error: 'Booking not found.' };

    const audit = makeAuditEvent(
      currentUser,
      action === 'confirm' ? 'booking.reconciled_confirmed' : 'booking.reconciled_refunded',
      `${bk.reference} (${bk.paymentReference})`,
      reason.trim()
    );

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => {
        if (b.id !== bookingId) return b;
        if (action === 'confirm') {
          return { ...b, status: 'confirmed', paymentStatus: 'paid' };
        }
        return {
          ...b,
          status: 'cancelled',
          paymentStatus: 'refunded',
          cancelledAt: new Date().toISOString(),
          cancelledBy: currentUser.name,
          cancellationReason: reason.trim(),
          refundEligibility: `Admin override refund ₹${b.totalAmount.toFixed(2)} processed`,
        };
      }),
      auditEvents: [audit, ...prev.auditEvents],
    }));
    return { ok: true };
  };

  const resetDemoState = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      users: SEED_USERS,
      providers: SEED_PROVIDERS,
      listings: SEED_LISTINGS,
      blocks: SEED_BLOCKS,
      vehicles: SEED_VEHICLES,
      bookings: SEED_BOOKINGS,
      reviews: SEED_REVIEWS,
      supportCases: SEED_SUPPORT_CASES,
      auditEvents: SEED_AUDIT_EVENTS,
      currentUserId: 'usr_cust_1',
    });
    setRoute({ page: 'search' });
  };

  return (
    <ParkEaseContext.Provider
      value={{
        route,
        navigate,
        currentUser,
        currentRole,
        currentProviderProfile,
        users: state.users,
        providers: state.providers,
        listings: state.listings,
        blocks: state.blocks,
        vehicles: state.vehicles,
        bookings: state.bookings,
        reviews: state.reviews,
        supportCases: state.supportCases,
        auditEvents: state.auditEvents,
        filters,
        setFilters,
        activeCheckoutBookingId,
        setActiveCheckoutBookingId,
        signInWithCredentials,
        quickSwitchUser,
        registerCustomer,
        registerProvider,
        signOut,
        updateCustomerProfile,
        addSavedVehicle,
        removeSavedVehicle,
        createHoldBooking,
        processCheckoutPayment,
        cancelBooking,
        createSupportCase,
        addReview,
        createProviderListing,
        updateProviderListing,
        createAvailabilityBlock,
        removeAvailabilityBlock,
        updateProviderBookingStatus,
        reviewListing,
        reviewProviderApplication,
        toggleListingSuspension,
        toggleUserSuspension,
        resolveSupportCase,
        reconcileBookingPayment,
        resetDemoState,
      }}
    >
      {children}
    </ParkEaseContext.Provider>
  );
};

export function useParkEase(): ParkEaseContextValue {
  const ctx = useContext(ParkEaseContext);
  if (!ctx) throw new Error('useParkEase must be used inside ParkEaseProvider');
  return ctx;
}
