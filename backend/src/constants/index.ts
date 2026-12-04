export const ROLES = ['customer', 'provider', 'admin'] as const;
export const VEHICLE_TYPES = ['two_wheeler', 'sedan', 'suv'] as const;
export const FACILITY_KINDS = [
  'covered_basement',
  'shaded_courtyard',
  'multi_level',
  'solar_carport',
  'residential_stilt',
] as const;
export const PAYMENT_METHODS = ['upi', 'card'] as const;
export const SUPPORT_CATEGORIES = [
  'space_unavailable',
  'access_issue',
  'payment_dispute',
  'listing_inaccuracy',
  'other',
] as const;

export const VEHICLE_LABELS = {
  two_wheeler: '2-Wheeler',
  sedan: 'Hatchback / Sedan',
  suv: 'SUV',
} as const;

export const REFRESH_COOKIE_NAME = 'parkease_refresh';
export const PASSWORD_RESET_TTL_MINUTES = 30;
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MINUTES = 15;
