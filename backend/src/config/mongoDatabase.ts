import { AsyncLocalStorage } from 'node:async_hooks';
import { IDatabase } from './interfaces-ref.ts';
import { hashPassword } from '../utils/crypto.ts';
import { config } from './env.ts';
import { logger } from './logger.ts';

export interface MongoSessionLike {
  withTransaction<T>(fn: () => Promise<T>): Promise<T>;
  endSession(): Promise<void>;
}

export interface MongoCursorLike<T> {
  sort(spec: Record<string, 1 | -1>): MongoCursorLike<T>;
  limit(n: number): MongoCursorLike<T>;
  toArray(): Promise<T[]>;
}

export interface MongoCollectionLike<T = Record<string, unknown>> {
  findOne(filter: Record<string, unknown>, options?: Record<string, unknown>): Promise<T | null>;
  find(filter: Record<string, unknown>, options?: Record<string, unknown>): MongoCursorLike<T>;
  insertOne(doc: T, options?: Record<string, unknown>): Promise<unknown>;
  insertMany(docs: T[], options?: Record<string, unknown>): Promise<unknown>;
  updateOne(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: Record<string, unknown>
  ): Promise<{ modifiedCount?: number; matchedCount?: number }>;
  updateMany(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options?: Record<string, unknown>
  ): Promise<{ modifiedCount?: number }>;
  deleteOne(filter: Record<string, unknown>, options?: Record<string, unknown>): Promise<{ deletedCount?: number }>;
  deleteMany(filter: Record<string, unknown>, options?: Record<string, unknown>): Promise<{ deletedCount?: number }>;
  countDocuments(filter?: Record<string, unknown>): Promise<number>;
  createIndex(keys: Record<string, 1 | -1>, options?: Record<string, unknown>): Promise<string>;
}

export interface MongoDbLike {
  collection<T = Record<string, unknown>>(name: string): MongoCollectionLike<T>;
}

export interface MongoClientLike {
  connect(): Promise<MongoClientLike>;
  db(name?: string): MongoDbLike;
  startSession(): MongoSessionLike;
  close(): Promise<void>;
}

function getDefaultWindow(): { arrivalIso: string; departureIso: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 14, 0, 0, 0);
  if (now.getHours() >= 19) {
    start.setDate(start.getDate() + 1);
  } else if (now.getHours() >= 14) {
    start.setHours(now.getHours() + 1, 0, 0, 0);
  }
  const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
  return {
    arrivalIso: start.toISOString(),
    departureIso: end.toISOString(),
  };
}

function extractDbNameFromUri(uri: string): string {
  try {
    const afterHost = uri.split('.mongodb.net/')[1] || '';
    const dbPart = afterHost.split('?')[0].trim();
    return dbPart || 'parkease';
  } catch {
    return 'parkease';
  }
}

export class MongoDatabase implements IDatabase {
  public readonly driver = 'mongodb' as const;
  private readonly sessionStorage = new AsyncLocalStorage<MongoSessionLike>();

  private constructor(
    private readonly client: MongoClientLike,
    public readonly mongoDb: MongoDbLike
  ) {}

  static async connect(uri: string = config.mongodbUri): Promise<MongoDatabase> {
    if (!uri) {
      throw new Error('MONGODB_URI must be set when STORAGE_DRIVER=mongodb.');
    }

    let mongodbPkg: { MongoClient: new (uri: string) => MongoClientLike };
    try {
      const modName = 'mongodb';
      mongodbPkg = (await import(modName)) as unknown as {
        MongoClient: new (uri: string) => MongoClientLike;
      };
    } catch {
      throw new Error(
        "MongoDB driver 'mongodb' is not installed. Run `npm install mongodb` in the project root."
      );
    }

    const client = new mongodbPkg.MongoClient(uri);
    await client.connect();
    const dbName = extractDbNameFromUri(uri);
    const mongoDb = client.db(dbName);
    const instance = new MongoDatabase(client, mongoDb);
    await instance.ensureIndexes();
    await instance.seedIfEmpty();
    logger.info('mongodb_connected', { dbName });
    return instance;
  }

  public getSession(): MongoSessionLike | undefined {
    return this.sessionStorage.getStore();
  }

  public sessionOptions(): Record<string, unknown> {
    const session = this.getSession();
    return session ? { session } : {};
  }

  public async runInTransaction<T>(fn: () => Promise<T>): Promise<T> {
    const existing = this.sessionStorage.getStore();
    if (existing) {
      return fn();
    }
    const session = this.client.startSession();
    try {
      return await session.withTransaction(async () => {
        return this.sessionStorage.run(session, fn);
      });
    } finally {
      await session.endSession();
    }
  }

  public async close(): Promise<void> {
    await this.client.close();
  }

  private async ensureIndexes(): Promise<void> {
    await Promise.all([
      this.mongoDb.collection('users').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('users').createIndex({ email: 1 }, { unique: true }),
      this.mongoDb.collection('refresh_tokens').createIndex({ tokenHash: 1 }, { unique: true }),
      this.mongoDb.collection('refresh_tokens').createIndex({ familyId: 1 }),
      this.mongoDb.collection('password_resets').createIndex({ tokenHash: 1 }, { unique: true }),
      this.mongoDb.collection('provider_profiles').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('provider_profiles').createIndex({ userId: 1 }, { unique: true }),
      this.mongoDb.collection('parking_listings').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('parking_listings').createIndex({ providerId: 1, approvalStatus: 1 }),
      this.mongoDb.collection('parking_listings').createIndex({ approvalStatus: 1, isActive: 1, area: 1 }),
      this.mongoDb.collection('availability_blocks').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('availability_blocks').createIndex({ listingId: 1, providerId: 1 }),
      this.mongoDb.collection('vehicles').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('vehicles').createIndex({ customerId: 1 }),
      this.mongoDb.collection('bookings').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('bookings').createIndex({ customerId: 1, idempotencyKey: 1 }, { unique: true }),
      this.mongoDb.collection('bookings').createIndex({ listingId: 1, status: 1, startIso: 1, endIso: 1 }),
      this.mongoDb.collection('bookings').createIndex({ providerId: 1, createdAt: -1 }),
      this.mongoDb.collection('payments').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('payments').createIndex({ bookingId: 1 }),
      this.mongoDb.collection('webhook_events').createIndex({ gatewayEventId: 1 }, { unique: true }),
      this.mongoDb.collection('reviews').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('reviews').createIndex({ bookingId: 1 }, { unique: true }),
      this.mongoDb.collection('support_cases').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('support_cases').createIndex({ trackingRef: 1 }, { unique: true }),
      this.mongoDb.collection('audit_events').createIndex({ id: 1 }, { unique: true }),
      this.mongoDb.collection('audit_events').createIndex({ timestamp: -1 }),
      this.mongoDb.collection('notification_log').createIndex({ id: 1 }, { unique: true }),
    ]);
  }

  public async seedIfEmpty(forceReset = false): Promise<void> {
    const count = await this.mongoDb.collection('users').countDocuments();
    if (!forceReset && count > 0) return;

    const defaultWin = getDefaultWindow();
    const nowIso = new Date().toISOString();
    const demoPasswordHash = hashPassword('parkease123');

    if (forceReset) {
      for (const col of [
        'notification_log',
        'audit_events',
        'support_cases',
        'reviews',
        'webhook_events',
        'payments',
        'bookings',
        'vehicles',
        'availability_blocks',
        'parking_listings',
        'provider_profiles',
        'password_resets',
        'refresh_tokens',
        'users',
      ]) {
        await this.mongoDb.collection(col).deleteMany({});
      }
    }

    await this.mongoDb.collection('users').insertMany([
      {
        id: 'usr_cust_1',
        name: 'Arjun Mehta',
        email: 'arjun.mehta@example.in',
        phone: '+91 98450 11234',
        passwordHash: demoPasswordHash,
        role: 'customer',
        status: 'active',
        tokenVersion: 1,
        failedLoginAttempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'usr_cust_other',
        name: 'Priya Subramanian',
        email: 'priya.s@example.in',
        phone: '+91 98450 22334',
        passwordHash: demoPasswordHash,
        role: 'customer',
        status: 'active',
        tokenVersion: 1,
        failedLoginAttempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'usr_cust_other2',
        name: 'Rohan Kulkarni',
        email: 'rohan.k@example.in',
        phone: '+91 98450 33445',
        passwordHash: demoPasswordHash,
        role: 'customer',
        status: 'active',
        tokenVersion: 1,
        failedLoginAttempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'usr_prov_1',
        name: 'Vikram Rao',
        email: 'ops@metroplaza.in',
        phone: '+91 98861 44510',
        passwordHash: demoPasswordHash,
        role: 'provider',
        status: 'active',
        providerId: 'prov_metro_plaza',
        tokenVersion: 1,
        failedLoginAttempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'usr_prov_2',
        name: 'Lakshmi Narayanan',
        email: 'lakshmi@srilakshmipark.in',
        phone: '+91 97402 88910',
        passwordHash: demoPasswordHash,
        role: 'provider',
        status: 'active',
        providerId: 'prov_sri_lakshmi',
        tokenVersion: 1,
        failedLoginAttempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'usr_prov_3',
        name: 'Siddharth Shetty',
        email: 'dispatch@blrmobility.in',
        phone: '+91 99001 77231',
        passwordHash: demoPasswordHash,
        role: 'provider',
        status: 'active',
        providerId: 'prov_central_hub',
        tokenVersion: 1,
        failedLoginAttempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'usr_admin_1',
        name: 'Kavya Nair',
        email: 'kavya.admin@parkease.in',
        phone: '+91 80 4120 9900',
        passwordHash: demoPasswordHash,
        role: 'admin',
        status: 'active',
        mfaVerified: true,
        tokenVersion: 1,
        failedLoginAttempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);

    await this.mongoDb.collection('provider_profiles').insertMany([
      {
        id: 'prov_metro_plaza',
        userId: 'usr_prov_1',
        businessName: 'Metro Plaza Ops',
        ownerName: 'Vikram Rao',
        contactPhone: '+91 98861 44510',
        contactEmail: 'ops@metroplaza.in',
        facilityType: 'commercial',
        status: 'approved',
        submittedAt: '2026-11-10T09:30:00.000Z',
        reviewReason: 'Commercial lease and municipal trade permit verified.',
      },
      {
        id: 'prov_sri_lakshmi',
        userId: 'usr_prov_2',
        businessName: 'Sri Lakshmi Properties',
        ownerName: 'Lakshmi Narayanan',
        contactPhone: '+91 97402 88910',
        contactEmail: 'lakshmi@srilakshmipark.in',
        facilityType: 'residential',
        status: 'pending',
        submittedAt: '2026-12-01T14:15:00.000Z',
      },
      {
        id: 'prov_central_hub',
        userId: 'usr_prov_3',
        businessName: 'Bengaluru Mobility Hubs',
        ownerName: 'Siddharth Shetty',
        contactPhone: '+91 99001 77231',
        contactEmail: 'dispatch@blrmobility.in',
        facilityType: 'commercial',
        status: 'approved',
        submittedAt: '2026-11-04T11:00:00.000Z',
        reviewReason: 'Multi-level facility inspection completed.',
      },
    ]);

    await this.mongoDb.collection('parking_listings').insertMany([
      {
        id: 'lst_100ft_plaza',
        refCode: 'LST-2041',
        providerId: 'prov_metro_plaza',
        providerName: 'Metro Plaza Ops',
        name: '100ft Rd Metro Plaza',
        area: 'Indiranagar',
        address: '742, 100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
        city: 'Bengaluru',
        landmark: 'Indiranagar Metro Station',
        distanceMeters: 220,
        mapPosition: { x: 58, y: 42 },
        facilityKind: 'covered_basement',
        facilityLabel: 'Covered basement',
        description:
          'Brightly lit B1 basement parking directly off 100 Feet Road with marked bays, ramp guidance, and full-time gate attendant.',
        totalCapacity: 24,
        pricePerHourInr: 60,
        operatingHours: { openHour: 6, closeHour: 23.5, label: '6:00 AM – 11:30 PM' },
        supportedVehicles: ['two_wheeler', 'sedan', 'suv'],
        maxHeightMeters: 2.1,
        cancellationCutoffHours: 1,
        accessInstructions:
          'Enter via Gate 2 on 100ft Rd next to the commercial lobby ramp. Show booking reference to the gate attendant before descending to Level B1.',
        securityNotes:
          'Entry gate CCTV and on-site attendant are provided by the facility operator. ParkEase does not provide vehicle insurance or risk guarantees.',
        highlights: ['Covered bays', 'Attendant on site', 'Entry CCTV', 'EV-friendly clearance'],
        imageUrl: '/src/assets/images/lot_indiranagar_plaza_1796286965953.jpg',
        approvalStatus: 'approved',
        reviewReason: 'Verified facility photos, gate instructions, and 24-bay layout.',
        isActive: true,
        instantConfirm: true,
        rating: 4.8,
        reviewCount: 42,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'lst_cmh_courtyard',
        refCode: 'LST-2048',
        providerId: 'prov_metro_plaza',
        providerName: 'Metro Plaza Ops',
        name: 'CMH Road Courtyard Lot',
        area: 'Indiranagar',
        address: '118, CMH Road, Near Indiranagar Metro East Exit, Bengaluru 560038',
        city: 'Bengaluru',
        landmark: 'CMH Road Metro East',
        distanceMeters: 450,
        mapPosition: { x: 64, y: 38 },
        facilityKind: 'shaded_courtyard',
        facilityLabel: 'Shaded courtyard',
        description:
          'Step-free ground-level courtyard under a steel shade canopy. Ideal for quick errands, metro commutes, and two-wheelers.',
        totalCapacity: 8,
        pricePerHourInr: 40,
        operatingHours: { openHour: 7, closeHour: 22, label: '7:00 AM – 10:00 PM' },
        supportedVehicles: ['two_wheeler', 'sedan'],
        cancellationCutoffHours: 1,
        accessInstructions:
          'Turn left immediately after the CMH signal into the stone-paved courtyard. Present your booking reference at the security desk.',
        securityNotes:
          'Perimeter lighting and daytime attendant provided by operator. No overnight storage beyond 10:00 PM closing.',
        highlights: ['Ground-level entry', 'Shaded canopy', 'Attendant on site'],
        imageUrl: '/src/assets/images/lot_koramangala_courtyard_1796286965756.jpg',
        approvalStatus: 'approved',
        isActive: true,
        instantConfirm: true,
        rating: 4.5,
        reviewCount: 19,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'lst_domlur_hub',
        refCode: 'LST-2055',
        providerId: 'prov_central_hub',
        providerName: 'Bengaluru Mobility Hubs',
        name: 'Domlur Flyover Hub',
        area: 'MG Road',
        address: '24, Old Airport Road, Near Domlur Flyover Ramp, Bengaluru 560071',
        city: 'Bengaluru',
        landmark: 'Domlur Flyover',
        distanceMeters: 850,
        mapPosition: { x: 48, y: 52 },
        facilityKind: 'multi_level',
        facilityLabel: 'Multi-level structure',
        description:
          '24-hour multi-storey parking complex serving MG Road, Trinity Circle, and Domlur offices with wide turning radii for SUVs.',
        totalCapacity: 32,
        pricePerHourInr: 80,
        operatingHours: { openHour: 0, closeHour: 24, label: 'Open 24 hours' },
        supportedVehicles: ['sedan', 'suv'],
        maxHeightMeters: 2.3,
        cancellationCutoffHours: 2,
        accessInstructions:
          'Use Lane 1 marked "Reserved Bookings" at the main booth. Barrier opens after attendant verifies your PK reference.',
        securityNotes:
          '24/7 entry booth and lane cameras managed by Bengaluru Mobility Hubs. ParkEase does not insure parked vehicles.',
        highlights: ['Open 24 hours', 'Wide SUV bays', 'Security booth'],
        imageUrl: '/src/assets/images/lot_mg_road_tower_1796286967394.jpg',
        approvalStatus: 'approved',
        isActive: true,
        instantConfirm: true,
        rating: 4.7,
        reviewCount: 64,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'lst_whitefield_solar',
        refCode: 'LST-2062',
        providerId: 'prov_central_hub',
        providerName: 'Bengaluru Mobility Hubs',
        name: 'ITPL Solar Carport Annex',
        area: 'Whitefield',
        address: 'Plot 14, Whitefield Main Rd, Pattandur Agrahara, Bengaluru 560066',
        city: 'Bengaluru',
        landmark: 'Pattandur Agrahara Metro',
        distanceMeters: 310,
        mapPosition: { x: 84, y: 44 },
        facilityKind: 'solar_carport',
        facilityLabel: 'Solar carport',
        description:
          'High-capacity shaded surface bays beneath solar roof canopies, minutes from ITPL and Pattandur Agrahara Metro.',
        totalCapacity: 40,
        pricePerHourInr: 50,
        operatingHours: { openHour: 6, closeHour: 23, label: '6:00 AM – 11:00 PM' },
        supportedVehicles: ['two_wheeler', 'sedan', 'suv'],
        cancellationCutoffHours: 1,
        accessInstructions:
          'Enter via Annex Gate B opposite the metro skywalk. Park in bays numbered V-01 through V-40.',
        securityNotes:
          'Gated campus perimeter with shift guards. ParkEase is a discovery marketplace and does not provide custody or insurance.',
        highlights: ['Solar canopy shade', '40 total bays', 'Near Purple Line Metro'],
        imageUrl: '/src/assets/images/lot_whitefield_techpark_1796286967201.jpg',
        approvalStatus: 'approved',
        isActive: true,
        instantConfirm: true,
        rating: 4.6,
        reviewCount: 31,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'lst_koramangala_stilt',
        refCode: 'LST-2070',
        providerId: 'prov_central_hub',
        providerName: 'Bengaluru Mobility Hubs',
        name: '4th Block Koramangala Stilt',
        area: 'Koramangala',
        address: '89, 80 Feet Road, 4th Block Koramangala, Bengaluru 560034',
        city: 'Bengaluru',
        landmark: 'Sony World Junction',
        distanceMeters: 190,
        mapPosition: { x: 52, y: 74 },
        facilityKind: 'residential_stilt',
        facilityLabel: 'Covered stilt bay',
        description:
          'Quiet, gated stilt-level parking in 4th Block Koramangala with numbered bays and easy access to cafés and clinics.',
        totalCapacity: 6,
        pricePerHourInr: 55,
        operatingHours: { openHour: 7, closeHour: 22.5, label: '7:00 AM – 10:30 PM' },
        supportedVehicles: ['two_wheeler', 'sedan'],
        maxHeightMeters: 2.0,
        cancellationCutoffHours: 1,
        accessInstructions:
          'Press buzzer at the timber gate and share your ParkEase booking code. Park strictly in visitor bays 21–26.',
        securityNotes: 'Gated property intercom and caretaker verification. Do not block residential exit lane.',
        highlights: ['Gated entry', 'Covered stilt', 'Numbered bays'],
        imageUrl: '/src/assets/images/lot_hsr_residential_1796286967825.jpg',
        approvalStatus: 'approved',
        isActive: true,
        instantConfirm: true,
        rating: 4.9,
        reviewCount: 15,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'lst_12th_main_pending',
        refCode: 'LST-2094',
        providerId: 'prov_metro_plaza',
        providerName: 'Metro Plaza Ops',
        name: '12th Main Annex Courtyard',
        area: 'Indiranagar',
        address: '45, 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
        city: 'Bengaluru',
        landmark: '12th Main Junction',
        distanceMeters: 340,
        mapPosition: { x: 55, y: 36 },
        facilityKind: 'shaded_courtyard',
        facilityLabel: 'Shaded courtyard',
        description:
          'Newly demarcated 8-bay annex courtyard behind 12th Main retail strip. Submitted for admin verification.',
        totalCapacity: 8,
        pricePerHourInr: 50,
        operatingHours: { openHour: 8, closeHour: 22, label: '8:00 AM – 10:00 PM' },
        supportedVehicles: ['two_wheeler', 'sedan'],
        cancellationCutoffHours: 1,
        accessInstructions: 'Enter from the side lane adjacent to 12th Main Cross. Caretaker opens sliding gate.',
        securityNotes: 'Fenced courtyard with night floodlights.',
        highlights: ['8 marked bays', 'Side lane entry'],
        imageUrl: '/src/assets/images/lot_koramangala_courtyard_1796286965756.jpg',
        approvalStatus: 'pending_review',
        isActive: false,
        instantConfirm: true,
        rating: 0,
        reviewCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'lst_kora_80ft_pending',
        refCode: 'LST-2098',
        providerId: 'prov_sri_lakshmi',
        providerName: 'Sri Lakshmi Properties',
        name: 'Koramangala 80ft Rd Driveway',
        area: 'Koramangala',
        address: '312, 6th Block, Koramangala 80ft Road, Bengaluru 560095',
        city: 'Bengaluru',
        landmark: 'Koramangala Indoor Stadium',
        distanceMeters: 280,
        mapPosition: { x: 46, y: 70 },
        facilityKind: 'residential_stilt',
        facilityLabel: 'Private stilt bay',
        description:
          'Four sheltered bays inside a private commercial-residential plot near Koramangala Indoor Stadium.',
        totalCapacity: 4,
        pricePerHourInr: 45,
        operatingHours: { openHour: 7, closeHour: 21, label: '7:00 AM – 9:00 PM' },
        supportedVehicles: ['sedan'],
        cancellationCutoffHours: 1,
        accessInstructions: 'Ring bell at Security Gate A and confirm last 4 digits of booking ref.',
        securityNotes: 'Manual gate latch; owner lives on premises.',
        highlights: ['Quiet street', '4 dedicated bays'],
        imageUrl: '/src/assets/images/lot_hsr_residential_1796286967825.jpg',
        approvalStatus: 'pending_review',
        isActive: false,
        instantConfirm: true,
        rating: 0,
        reviewCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);

    await this.mongoDb.collection('availability_blocks').insertOne({
      id: 'blk_1',
      listingId: 'lst_cmh_courtyard',
      providerId: 'prov_metro_plaza',
      startIso: defaultWin.arrivalIso,
      endIso: defaultWin.departureIso,
      blockedSpaces: 2,
      reason: 'Canopy lighting maintenance in Bays 7–8',
      createdAt: '2026-12-03T06:30:00.000Z',
    });

    await this.mongoDb.collection('vehicles').insertMany([
      {
        id: 'veh_1',
        customerId: 'usr_cust_1',
        type: 'sedan',
        registrationNumber: 'KA 03 MG 4821',
        nickname: 'Honda City (White)',
        createdAt: nowIso,
      },
      {
        id: 'veh_2',
        customerId: 'usr_cust_1',
        type: 'two_wheeler',
        registrationNumber: 'KA 05 JH 2190',
        nickname: 'Ather 450X',
        createdAt: nowIso,
      },
    ]);

    await this.mongoDb.collection('bookings').insertMany([
      {
        id: 'bk_8492',
        reference: 'PK-2026-8492',
        customerId: 'usr_cust_1',
        customerName: 'Arjun Mehta',
        listingId: 'lst_100ft_plaza',
        providerId: 'prov_metro_plaza',
        listingName: '100ft Rd Metro Plaza',
        listingArea: 'Indiranagar',
        listingAddress: '742, 100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
        listingImageUrl: '/src/assets/images/lot_indiranagar_plaza_1796286965953.jpg',
        vehicleType: 'sedan',
        vehicleReg: 'KA 03 MG 4821',
        startIso: defaultWin.arrivalIso,
        endIso: defaultWin.departureIso,
        durationHours: 4,
        hourlyRate: 60,
        baseAmount: 240,
        platformFee: 15,
        gstAmount: 2.7,
        totalAmount: 257.7,
        cancellationPolicyText: 'Free cancellation up to 1 hour before arrival time.',
        cancellationCutoffHours: 1,
        accessInstructions:
          'Enter via Gate 2 on 100ft Rd next to the commercial lobby ramp. Show booking reference PK-2026-8492 to the attendant.',
        status: 'confirmed',
        paymentStatus: 'paid',
        paymentMethod: 'upi',
        paymentReference: 'PAY-UPI-994021',
        idempotencyKey: 'idem_seed_8492',
        createdAt: '2026-12-03T07:15:00.000Z',
      },
      {
        id: 'bk_8499',
        reference: 'PK-2026-8499',
        customerId: 'usr_cust_other',
        customerName: 'Priya Subramanian',
        listingId: 'lst_cmh_courtyard',
        providerId: 'prov_metro_plaza',
        listingName: 'CMH Road Courtyard Lot',
        listingArea: 'Indiranagar',
        listingAddress: '118, CMH Road, Near Indiranagar Metro East Exit, Bengaluru 560038',
        listingImageUrl: '/src/assets/images/lot_koramangala_courtyard_1796286965756.jpg',
        vehicleType: 'sedan',
        vehicleReg: 'KA 01 MJ 9012',
        startIso: defaultWin.arrivalIso,
        endIso: defaultWin.departureIso,
        durationHours: 4,
        hourlyRate: 40,
        baseAmount: 160,
        platformFee: 15,
        gstAmount: 2.7,
        totalAmount: 177.7,
        cancellationPolicyText: 'Free cancellation up to 1 hour before arrival time.',
        cancellationCutoffHours: 1,
        accessInstructions: 'Present reference PK-2026-8499 at the courtyard desk.',
        status: 'confirmed',
        paymentStatus: 'paid',
        paymentMethod: 'card',
        paymentReference: 'PAY-CRD-772109',
        idempotencyKey: 'idem_seed_8499',
        createdAt: '2026-12-03T08:02:00.000Z',
      },
      {
        id: 'bk_8410',
        reference: 'PK-2026-8410',
        customerId: 'usr_cust_other2',
        customerName: 'Rohan Kulkarni',
        listingId: 'lst_domlur_hub',
        providerId: 'prov_central_hub',
        listingName: 'Domlur Flyover Hub',
        listingArea: 'MG Road',
        listingAddress: '24, Old Airport Road, Near Domlur Flyover Ramp, Bengaluru 560071',
        listingImageUrl: '/src/assets/images/lot_mg_road_tower_1796286967394.jpg',
        vehicleType: 'suv',
        vehicleReg: 'KA 04 NW 3318',
        startIso: defaultWin.arrivalIso,
        endIso: defaultWin.departureIso,
        durationHours: 3,
        hourlyRate: 80,
        baseAmount: 240,
        platformFee: 15,
        gstAmount: 2.7,
        totalAmount: 257.7,
        cancellationPolicyText: 'Free cancellation up to 2 hours before arrival time.',
        cancellationCutoffHours: 2,
        accessInstructions: 'Use Lane 1 at main booth.',
        status: 'reconciliation_required',
        paymentStatus: 'paid',
        paymentMethod: 'upi',
        paymentReference: 'PAY-UPI-991044',
        idempotencyKey: 'idem_seed_8410',
        createdAt: '2026-12-03T04:40:00.000Z',
      },
      {
        id: 'bk_7910',
        reference: 'PK-2026-7910',
        customerId: 'usr_cust_1',
        customerName: 'Arjun Mehta',
        listingId: 'lst_domlur_hub',
        providerId: 'prov_central_hub',
        listingName: 'Domlur Flyover Hub',
        listingArea: 'MG Road',
        listingAddress: '24, Old Airport Road, Near Domlur Flyover Ramp, Bengaluru 560071',
        listingImageUrl: '/src/assets/images/lot_mg_road_tower_1796286967394.jpg',
        vehicleType: 'sedan',
        vehicleReg: 'KA 03 MG 4821',
        startIso: '2026-11-28T04:30:00.000Z',
        endIso: '2026-11-28T07:30:00.000Z',
        durationHours: 3,
        hourlyRate: 80,
        baseAmount: 240,
        platformFee: 15,
        gstAmount: 2.7,
        totalAmount: 257.7,
        cancellationPolicyText: 'Free cancellation up to 2 hours before arrival time.',
        cancellationCutoffHours: 2,
        accessInstructions: 'Use Lane 1 marked Reserved Bookings.',
        status: 'completed',
        paymentStatus: 'paid',
        paymentMethod: 'upi',
        paymentReference: 'PAY-UPI-883412',
        idempotencyKey: 'idem_seed_7910',
        createdAt: '2026-11-27T18:10:00.000Z',
        checkInAt: '2026-11-28T04:35:00.000Z',
        checkInActor: 'Siddharth Shetty',
        completedAt: '2026-11-28T07:28:00.000Z',
        completedActor: 'Siddharth Shetty',
      },
      {
        id: 'bk_7604',
        reference: 'PK-2026-7604',
        customerId: 'usr_cust_1',
        customerName: 'Arjun Mehta',
        listingId: 'lst_cmh_courtyard',
        providerId: 'prov_metro_plaza',
        listingName: 'CMH Road Courtyard Lot',
        listingArea: 'Indiranagar',
        listingAddress: '118, CMH Road, Near Indiranagar Metro East Exit, Bengaluru 560038',
        listingImageUrl: '/src/assets/images/lot_koramangala_courtyard_1796286965756.jpg',
        vehicleType: 'sedan',
        vehicleReg: 'KA 03 MG 4821',
        startIso: '2026-11-22T10:30:00.000Z',
        endIso: '2026-11-22T12:30:00.000Z',
        durationHours: 2,
        hourlyRate: 40,
        baseAmount: 80,
        platformFee: 15,
        gstAmount: 2.7,
        totalAmount: 97.7,
        cancellationPolicyText: 'Free cancellation up to 1 hour before arrival time.',
        cancellationCutoffHours: 1,
        accessInstructions: 'Present reference at security desk.',
        status: 'cancelled',
        paymentStatus: 'refunded',
        paymentMethod: 'upi',
        paymentReference: 'PAY-UPI-771002',
        idempotencyKey: 'idem_seed_7604',
        createdAt: '2026-11-21T16:20:00.000Z',
        cancelledAt: '2026-11-22T08:15:00.000Z',
        cancelledBy: 'Arjun Mehta',
        cancellationReason: 'Change in travel plan',
        refundEligibility: 'Full refund ₹97.70 processed via UPI',
      },
    ]);

    await this.mongoDb.collection('reviews').insertMany([
      {
        id: 'rev_1',
        listingId: 'lst_100ft_plaza',
        bookingId: 'bk_past_1',
        customerId: 'usr_cust_other',
        customerName: 'Deepak Hegde',
        rating: 5,
        comment: 'Clean basement markings and the attendant checked my booking reference in 20 seconds.',
        createdAt: '2026-11-29T13:00:00.000Z',
      },
      {
        id: 'rev_2',
        listingId: 'lst_100ft_plaza',
        bookingId: 'bk_past_2',
        customerId: 'usr_cust_other2',
        customerName: 'Sneha Iyer',
        rating: 5,
        comment: 'Easy exit onto 100ft Rd and accurate clearance for mid-size SUVs.',
        createdAt: '2026-11-25T16:40:00.000Z',
      },
      {
        id: 'rev_3',
        listingId: 'lst_domlur_hub',
        bookingId: 'bk_7910',
        customerId: 'usr_cust_1',
        customerName: 'Arjun Mehta',
        rating: 5,
        comment: 'Smooth 24/7 entry even early morning. Reserved lane was clear.',
        createdAt: '2026-11-28T09:00:00.000Z',
      },
    ]);

    await this.mongoDb.collection('support_cases').insertOne({
      id: 'sup_1',
      trackingRef: 'SUP-2026-304',
      bookingReference: 'PK-2026-8410',
      listingId: 'lst_domlur_hub',
      reporterId: 'usr_cust_other2',
      reporterName: 'Rohan Kulkarni',
      category: 'payment_dispute',
      message:
        'UPI debited ₹257.70 after browser refreshed during checkout; booking still shows reconciliation needed.',
      status: 'open',
      assignedTo: 'Kavya Nair',
      createdAt: '2026-12-03T04:52:00.000Z',
      updatedAt: '2026-12-03T04:52:00.000Z',
    });

    await this.mongoDb.collection('audit_events').insertMany([
      {
        id: 'aud_1',
        timestamp: '2026-12-03T06:12:00.000Z',
        actorId: 'usr_admin_1',
        actorName: 'kavya.admin',
        actorRole: 'admin',
        action: 'listing.approved',
        target: 'LST-2041 (100ft Rd Metro Plaza)',
        reason: 'Verified facility photos, gate instructions, and 24-bay layout.',
        correlationId: 'corr_9a4e102',
      },
      {
        id: 'aud_2',
        timestamp: '2026-12-03T04:55:00.000Z',
        actorId: 'usr_admin_1',
        actorName: 'kavya.admin',
        actorRole: 'admin',
        action: 'payment.flagged_reconcile',
        target: 'PK-2026-8410 (PAY-UPI-991044)',
        reason: 'Late gateway webhook received after 10-min hold window; queued for ops confirmation or refund.',
        correlationId: 'corr_8b1c440',
      },
    ]);
  }
}
