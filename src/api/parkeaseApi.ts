import {
  AuditEvent,
  AvailabilityBlock,
  Booking,
  FacilityKind,
  ListingApprovalStatus,
  ParkingListing,
  PaymentMethod,
  ProviderProfile,
  Review,
  SavedVehicle,
  SimulatedGatewayMode,
  SupportCase,
  SupportCategory,
  UserAccount,
  VehicleType,
} from '../types/parkease';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  code?: string;
  errors?: Array<{ field: string; message: string }>;
}

let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<ApiResponse<T>> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryAccessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  const res = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const refreshRes = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    if (refreshRes.ok) {
      const refreshJson = (await refreshRes.json()) as ApiResponse<{ accessToken: string }>;
      if (refreshJson.data?.accessToken) {
        inMemoryAccessToken = refreshJson.data.accessToken;
        return request<T>(path, options, false);
      }
    }
  }

  if (res.status === 204) {
    return { success: true };
  }

  return (await res.json()) as ApiResponse<T>;
}

export const parkeaseApi = {
  health: () => request<{ status: string; storageDriver: string }>('/health'),

  auth: {
    register: (body: { name: string; email: string; phone: string; password: string }) =>
      request<{ accessToken: string; user: UserAccount }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    registerProvider: (body: {
      ownerName: string;
      businessName: string;
      email: string;
      phone: string;
      facilityType: 'commercial' | 'residential';
      password: string;
    }) =>
      request<{ accessToken: string; user: UserAccount; providerProfile: ProviderProfile }>(
        '/auth/register-provider',
        { method: 'POST', body: JSON.stringify(body) }
      ),
    login: (email: string, password: string) =>
      request<{ accessToken: string; user: UserAccount; providerProfile?: ProviderProfile | null }>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) }
      ),
    refresh: () =>
      request<{ accessToken: string; user: UserAccount; providerProfile?: ProviderProfile | null }>(
        '/auth/refresh',
        { method: 'POST' },
        false
      ),
    logout: () => request<void>('/auth/logout', { method: 'POST' }, false),
    forgotPassword: (email: string) =>
      request<{ message: string; resetToken?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    resetPassword: (token: string, newPassword: string) =>
      request<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      }),
  },

  users: {
    me: () => request<{ user: UserAccount; providerProfile: ProviderProfile | null }>('/users/me'),
    updateMe: (name: string, phone: string) =>
      request<{ user: UserAccount }>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ name, phone }),
      }),
    listVehicles: () => request<{ vehicles: SavedVehicle[] }>('/vehicles'),
    addVehicle: (body: { type: VehicleType; registrationNumber: string; nickname: string }) =>
      request<{ vehicle: SavedVehicle }>('/vehicles', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    deleteVehicle: (id: string) => request<void>(`/vehicles/${id}`, { method: 'DELETE' }),
  },

  listings: {
    search: (params: Record<string, string | number | boolean | undefined>) => {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '') qs.set(k, String(v));
      }
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request<{ listings: ParkingListing[] }>(`/listings${suffix}`);
    },
    detail: (id: string, arrivalIso?: string, departureIso?: string) => {
      const qs = new URLSearchParams();
      if (arrivalIso) qs.set('arrivalIso', arrivalIso);
      if (departureIso) qs.set('departureIso', departureIso);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request<{ listing: ParkingListing; reviews: Review[] }>(`/listings/${id}${suffix}`);
    },
    addReview: (listingId: string, body: { bookingId: string; rating: number; comment: string }) =>
      request<{ review: Review }>(`/listings/${listingId}/reviews`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  bookings: {
    list: () => request<{ bookings: Booking[] }>('/bookings'),
    get: (id: string) => request<{ booking: Booking }>(`/bookings/${id}`),
    createHold: (body: {
      listingId: string;
      arrivalIso: string;
      departureIso: string;
      vehicleType: VehicleType;
      vehicleReg?: string;
      idempotencyKey?: string;
    }) =>
      request<{ booking: Booking; replayed: boolean }>('/bookings/holds', {
        method: 'POST',
        headers: body.idempotencyKey ? { 'Idempotency-Key': body.idempotencyKey } : undefined,
        body: JSON.stringify(body),
      }),
    cancel: (id: string, reason: string) =>
      request<{ booking: Booking }>(`/bookings/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    checkoutPayment: (body: {
      bookingId: string;
      vehicleReg: string;
      paymentMethod: PaymentMethod;
      acceptedPolicy: boolean;
      gatewayMode: SimulatedGatewayMode;
    }) =>
      request<{ booking: Booking }>('/payments/checkout', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  support: {
    list: () => request<{ supportCases: SupportCase[] }>('/support-cases'),
    create: (body: {
      bookingReference?: string;
      listingId?: string;
      category: SupportCategory;
      message: string;
    }) =>
      request<{ supportCase: SupportCase }>('/support-cases', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  provider: {
    profile: () => request<{ profile: ProviderProfile }>('/provider/profile'),
    listings: () => request<{ listings: ParkingListing[] }>('/provider/listings'),
    createListing: (body: {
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
      facilityKind: FacilityKind;
      facilityLabel: string;
    }) =>
      request<{ listing: ParkingListing }>('/provider/listings', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateListing: (id: string, updates: Partial<ParkingListing>) =>
      request<{ listing: ParkingListing }>(`/provider/listings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }),
    listBlocks: () => request<{ blocks: AvailabilityBlock[] }>('/provider/blocks'),
    createBlock: (body: {
      listingId: string;
      startIso: string;
      endIso: string;
      blockedSpaces: number;
      reason: string;
    }) =>
      request<{ block: AvailabilityBlock }>('/provider/blocks', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    deleteBlock: (id: string) => request<void>(`/provider/blocks/${id}`, { method: 'DELETE' }),
    listBookings: () => request<{ bookings: Booking[] }>('/provider/bookings'),
    updateBookingStatus: (id: string, status: 'in_progress' | 'completed') =>
      request<{ booking: Booking }>(`/provider/bookings/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
  },

  admin: {
    overview: () =>
      request<{
        users: UserAccount[];
        providers: ProviderProfile[];
        listings: ParkingListing[];
        bookings: Booking[];
        supportCases: SupportCase[];
        auditEvents: AuditEvent[];
      }>('/admin/overview'),
    search: (q: string) =>
      request<{ users: UserAccount[]; listings: ParkingListing[]; bookings: Booking[] }>(
        `/admin/search?q=${encodeURIComponent(q)}`
      ),
    reviewProvider: (id: string, decision: 'approved' | 'rejected', reason: string) =>
      request<{ provider: ProviderProfile }>(`/admin/providers/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason }),
      }),
    reviewListing: (
      id: string,
      decision: Extract<ListingApprovalStatus, 'approved' | 'rejected' | 'changes_requested'>,
      reason: string
    ) =>
      request<{ listing: ParkingListing }>(`/admin/listings/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason }),
      }),
    toggleListingSuspension: (id: string, suspend: boolean, reason: string) =>
      request<{ listing: ParkingListing }>(`/admin/listings/${id}/suspension`, {
        method: 'POST',
        body: JSON.stringify({ suspend, reason }),
      }),
    toggleUserSuspension: (id: string, suspend: boolean, reason: string) =>
      request<{ user: UserAccount }>(`/admin/users/${id}/suspension`, {
        method: 'POST',
        body: JSON.stringify({ suspend, reason }),
      }),
    resolveSupportCase: (id: string, notes: string) =>
      request<{ supportCase: SupportCase }>(`/admin/support-cases/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }),
    reconcileBooking: (id: string, action: 'confirm' | 'refund', reason: string) =>
      request<{ booking: Booking }>(`/admin/bookings/${id}/reconcile`, {
        method: 'POST',
        body: JSON.stringify({ action, reason }),
      }),
    auditEvents: () => request<{ auditEvents: AuditEvent[] }>('/admin/audit-events'),
  },
};
