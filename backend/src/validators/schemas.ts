import {
  FACILITY_KINDS,
  PAYMENT_METHODS,
  SUPPORT_CATEGORIES,
  VEHICLE_TYPES,
} from '../constants/index.ts';
import {
  FacilityKind,
  ListingApprovalStatus,
  PaymentMethod,
  SimulatedGatewayMode,
  SupportCategory,
  VehicleType,
} from '../models/types.ts';
import { validateIndianRegNumber } from '../utils/availability.ts';
import { FieldError, ValidationError } from '../utils/errors.ts';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+\d][\d\s-]{7,19}$/;

function asObject(val: unknown): Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  return val as Record<string, unknown>;
}

function reqString(
  obj: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
  errors: FieldError[]
): string {
  const raw = obj[field];
  if (typeof raw !== 'string') {
    errors.push({ field, message: `${field} must be a string.` });
    return '';
  }
  const trimmed = raw.trim();
  if (trimmed.length < min || trimmed.length > max) {
    errors.push({ field, message: `${field} must be between ${min} and ${max} characters.` });
  }
  return trimmed;
}

function optString(obj: Record<string, unknown>, field: string, max: number, errors: FieldError[]): string | undefined {
  const raw = obj[field];
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') {
    errors.push({ field, message: `${field} must be a string.` });
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.length > max) {
    errors.push({ field, message: `${field} must be at most ${max} characters.` });
  }
  return trimmed;
}

function throwIfErrors(errors: FieldError[]): void {
  if (errors.length > 0) {
    throw new ValidationError(errors[0].message, errors);
  }
}

export function validateRegisterCustomer(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const name = reqString(obj, 'name', 2, 120, errors);
  const email = reqString(obj, 'email', 5, 254, errors).toLowerCase();
  if (email && !EMAIL_REGEX.test(email)) {
    errors.push({ field: 'email', message: 'Enter a valid email address.' });
  }
  const phone = reqString(obj, 'phone', 8, 20, errors);
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.push({ field: 'phone', message: 'Enter a valid phone number.' });
  }
  const password = typeof obj.password === 'string' ? obj.password : '';
  if (password.length < 6 || password.length > 128) {
    errors.push({ field: 'password', message: 'Password must be between 6 and 128 characters.' });
  }
  throwIfErrors(errors);
  return { name, email, phone, password };
}

export function validateRegisterProvider(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const ownerName = reqString(obj, 'ownerName', 2, 120, errors);
  const businessName = reqString(obj, 'businessName', 2, 120, errors);
  const email = reqString(obj, 'email', 5, 254, errors).toLowerCase();
  if (email && !EMAIL_REGEX.test(email)) {
    errors.push({ field: 'email', message: 'Enter a valid email address.' });
  }
  const phone = reqString(obj, 'phone', 8, 20, errors);
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.push({ field: 'phone', message: 'Enter a valid phone number.' });
  }
  const facilityType = obj.facilityType;
  if (facilityType !== 'commercial' && facilityType !== 'residential') {
    errors.push({ field: 'facilityType', message: 'facilityType must be commercial or residential.' });
  }
  const password = typeof obj.password === 'string' ? obj.password : '';
  if (password.length < 6 || password.length > 128) {
    errors.push({ field: 'password', message: 'Password must be between 6 and 128 characters.' });
  }
  throwIfErrors(errors);
  return {
    ownerName,
    businessName,
    email,
    phone,
    facilityType: facilityType as 'commercial' | 'residential',
    password,
  };
}

export function validateLogin(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const email = reqString(obj, 'email', 3, 254, errors).toLowerCase();
  const password = typeof obj.password === 'string' ? obj.password : '';
  if (!password) {
    errors.push({ field: 'password', message: 'Password is required.' });
  }
  throwIfErrors(errors);
  return { email, password };
}

export function validateUpdateProfile(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const name = reqString(obj, 'name', 2, 120, errors);
  const phone = reqString(obj, 'phone', 8, 20, errors);
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.push({ field: 'phone', message: 'Enter a valid phone number.' });
  }
  throwIfErrors(errors);
  return { name, phone };
}

export function validateAddVehicle(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const type = obj.type as VehicleType;
  if (!VEHICLE_TYPES.includes(type)) {
    errors.push({ field: 'type', message: 'Select a valid vehicle type.' });
  }
  const registrationNumber = reqString(obj, 'registrationNumber', 5, 20, errors).toUpperCase();
  if (registrationNumber && !validateIndianRegNumber(registrationNumber)) {
    errors.push({
      field: 'registrationNumber',
      message: 'Enter a valid registration number (e.g. KA 03 MG 4821).',
    });
  }
  const nickname = optString(obj, 'nickname', 60, errors) || 'Saved Vehicle';
  throwIfErrors(errors);
  return { type, registrationNumber, nickname };
}

export function validateCreateListing(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const name = reqString(obj, 'name', 2, 120, errors);
  const area = reqString(obj, 'area', 2, 80, errors);
  const address = reqString(obj, 'address', 5, 240, errors);
  const landmark = optString(obj, 'landmark', 120, errors) || area;
  const accessInstructions = reqString(obj, 'accessInstructions', 5, 500, errors);
  const securityNotes =
    optString(obj, 'securityNotes', 500, errors) ||
    'Facility rules managed by provider. ParkEase does not guarantee vehicle safety or insurance.';
  const totalCapacity = Number(obj.totalCapacity);
  if (!Number.isInteger(totalCapacity) || totalCapacity <= 0 || totalCapacity > 10000) {
    errors.push({ field: 'totalCapacity', message: 'Bookable capacity must be a positive whole number.' });
  }
  const pricePerHourInr = Number(obj.pricePerHourInr);
  if (!Number.isFinite(pricePerHourInr) || pricePerHourInr <= 0 || pricePerHourInr > 10000) {
    errors.push({ field: 'pricePerHourInr', message: 'Hourly price must be greater than ₹0.' });
  }
  const openHour = Number(obj.openHour ?? 6);
  const closeHour = Number(obj.closeHour ?? 23);
  if (!Number.isFinite(openHour) || !Number.isFinite(closeHour) || openHour < 0 || closeHour > 24 || openHour >= closeHour) {
    errors.push({ field: 'operatingHours', message: 'Closing hour must be after opening hour (0–24).' });
  }
  const openLabel = optString(obj, 'openLabel', 60, errors) || `${openHour}:00 – ${closeHour}:00`;
  const supportedVehicles = Array.isArray(obj.supportedVehicles)
    ? (obj.supportedVehicles.filter((v): v is VehicleType =>
        VEHICLE_TYPES.includes(v as VehicleType)
      ) as VehicleType[])
    : [];
  if (supportedVehicles.length === 0) {
    errors.push({ field: 'supportedVehicles', message: 'Select at least one supported vehicle category.' });
  }
  const facilityKind = (obj.facilityKind || 'covered_basement') as FacilityKind;
  if (!FACILITY_KINDS.includes(facilityKind)) {
    errors.push({ field: 'facilityKind', message: 'Invalid facilityKind.' });
  }
  const facilityLabel = optString(obj, 'facilityLabel', 60, errors) || 'Covered facility';
  throwIfErrors(errors);
  return {
    name,
    area,
    address,
    landmark,
    totalCapacity,
    pricePerHourInr,
    openHour,
    closeHour,
    openLabel,
    supportedVehicles,
    accessInstructions,
    securityNotes,
    facilityKind,
    facilityLabel,
  };
}

export function validateUpdateListing(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const updates: Record<string, unknown> = {};

  if (obj.name !== undefined) {
    updates.name = reqString(obj, 'name', 2, 120, errors);
  }
  if (obj.totalCapacity !== undefined) {
    const cap = Number(obj.totalCapacity);
    if (!Number.isInteger(cap) || cap <= 0 || cap > 10000) {
      errors.push({ field: 'totalCapacity', message: 'Capacity must be a positive integer.' });
    } else {
      updates.totalCapacity = cap;
    }
  }
  if (obj.pricePerHourInr !== undefined) {
    const price = Number(obj.pricePerHourInr);
    if (!Number.isFinite(price) || price <= 0 || price > 10000) {
      errors.push({ field: 'pricePerHourInr', message: 'Hourly price must be greater than ₹0.' });
    } else {
      updates.pricePerHourInr = price;
    }
  }
  if (obj.accessInstructions !== undefined) {
    updates.accessInstructions = reqString(obj, 'accessInstructions', 5, 500, errors);
  }
  if (obj.securityNotes !== undefined) {
    updates.securityNotes = reqString(obj, 'securityNotes', 5, 500, errors);
  }
  if (obj.isActive !== undefined) {
    if (typeof obj.isActive !== 'boolean') {
      errors.push({ field: 'isActive', message: 'isActive must be boolean.' });
    } else {
      updates.isActive = obj.isActive;
    }
  }
  throwIfErrors(errors);
  return updates;
}

export function validateCreateBlock(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const listingId = reqString(obj, 'listingId', 2, 80, errors);
  const startIso = reqString(obj, 'startIso', 10, 40, errors);
  const endIso = reqString(obj, 'endIso', 10, 40, errors);
  const blockedSpaces = Number(obj.blockedSpaces);
  if (!Number.isInteger(blockedSpaces) || blockedSpaces <= 0) {
    errors.push({ field: 'blockedSpaces', message: 'Blocked spaces must be a positive integer.' });
  }
  const reason = optString(obj, 'reason', 200, errors) || 'Provider maintenance block';
  throwIfErrors(errors);
  return { listingId, startIso, endIso, blockedSpaces, reason };
}

export function validateCreateHold(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const listingId = reqString(obj, 'listingId', 2, 80, errors);
  const arrivalIso = reqString(obj, 'arrivalIso', 10, 40, errors);
  const departureIso = reqString(obj, 'departureIso', 10, 40, errors);
  const vehicleType = obj.vehicleType as VehicleType;
  if (!VEHICLE_TYPES.includes(vehicleType)) {
    errors.push({ field: 'vehicleType', message: 'Invalid vehicleType.' });
  }
  const vehicleReg = optString(obj, 'vehicleReg', 20, errors);
  if (vehicleReg && !validateIndianRegNumber(vehicleReg)) {
    errors.push({ field: 'vehicleReg', message: 'Enter a valid vehicle registration number.' });
  }
  const idempotencyKey = optString(obj, 'idempotencyKey', 120, errors);
  throwIfErrors(errors);
  return { listingId, arrivalIso, departureIso, vehicleType, vehicleReg, idempotencyKey };
}

export function validateCheckoutPayment(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const bookingId = reqString(obj, 'bookingId', 2, 80, errors);
  const vehicleReg = reqString(obj, 'vehicleReg', 5, 20, errors).toUpperCase();
  if (vehicleReg && !validateIndianRegNumber(vehicleReg)) {
    errors.push({
      field: 'vehicleReg',
      message: 'Enter a valid vehicle registration number (e.g. KA 03 MG 4821).',
    });
  }
  const paymentMethod = obj.paymentMethod as PaymentMethod;
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    errors.push({ field: 'paymentMethod', message: 'paymentMethod must be upi or card.' });
  }
  if (obj.acceptedPolicy !== true) {
    errors.push({ field: 'acceptedPolicy', message: 'Please accept the cancellation policy before proceeding.' });
  }
  const validModes: SimulatedGatewayMode[] = [
    'verified_success',
    'gateway_pending',
    'gateway_failed',
    'paid_conflict',
  ];
  const gatewayMode = (obj.gatewayMode || 'verified_success') as SimulatedGatewayMode;
  if (!validModes.includes(gatewayMode)) {
    errors.push({ field: 'gatewayMode', message: 'Invalid gatewayMode.' });
  }
  throwIfErrors(errors);
  return { bookingId, vehicleReg, paymentMethod, acceptedPolicy: true as const, gatewayMode };
}

export function validateSupportCase(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const category = obj.category as SupportCategory;
  if (!SUPPORT_CATEGORIES.includes(category)) {
    errors.push({ field: 'category', message: 'Invalid support category.' });
  }
  const message = reqString(obj, 'message', 5, 1000, errors);
  const bookingReference = optString(obj, 'bookingReference', 40, errors);
  const listingId = optString(obj, 'listingId', 80, errors);
  throwIfErrors(errors);
  return { category, message, bookingReference, listingId };
}

export function validateReview(body: unknown) {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const bookingId = reqString(obj, 'bookingId', 2, 80, errors);
  const rating = Number(obj.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.push({ field: 'rating', message: 'Rating must be an integer between 1 and 5.' });
  }
  const comment = reqString(obj, 'comment', 3, 1000, errors);
  throwIfErrors(errors);
  return { bookingId, rating, comment };
}

export function validateAdminReason(body: unknown, field = 'reason') {
  const obj = asObject(body);
  const errors: FieldError[] = [];
  const reason = reqString(obj, field, 3, 500, errors);
  throwIfErrors(errors);
  return { reason, obj };
}

export function validateListingDecision(body: unknown) {
  const { reason, obj } = validateAdminReason(body, 'reason');
  const decision = obj.decision as Extract<
    ListingApprovalStatus,
    'approved' | 'rejected' | 'changes_requested'
  >;
  if (decision !== 'approved' && decision !== 'rejected' && decision !== 'changes_requested') {
    throw new ValidationError('decision must be approved, rejected, or changes_requested.');
  }
  return { decision, reason };
}

export function validateProviderDecision(body: unknown) {
  const { reason, obj } = validateAdminReason(body, 'reason');
  const decision = obj.decision;
  if (decision !== 'approved' && decision !== 'rejected') {
    throw new ValidationError('decision must be approved or rejected.');
  }
  return { decision: decision as 'approved' | 'rejected', reason };
}
