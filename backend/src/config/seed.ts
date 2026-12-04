import { ParkEaseDatabase } from './database.ts';
import { hashPassword } from '../utils/crypto.ts';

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

export function seedDatabaseIfEmpty(db: ParkEaseDatabase, forceReset = false): void {
  const countRow = db.sqlite.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (!forceReset && countRow.cnt > 0) {
    return;
  }

  const defaultWin = getDefaultWindow();
  const nowIso = new Date().toISOString();
  const demoPasswordHash = hashPassword('parkease123');

  db.runInTransactionSync(() => {
    if (forceReset) {
      for (const table of [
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
        db.sqlite.exec(`DELETE FROM ${table}`);
      }
    }

    const insertUser = db.sqlite.prepare(`
      INSERT INTO users (id, name, email, phone, passwordHash, role, status, providerId, mfaVerified, tokenVersion, failedLoginAttempts, lockedUntil, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, NULL, ?, ?)
    `);

    const users = [
      ['usr_cust_1', 'Arjun Mehta', 'arjun.mehta@example.in', '+91 98450 11234', 'customer', 'active', null, 0],
      ['usr_cust_other', 'Priya Subramanian', 'priya.s@example.in', '+91 98450 22334', 'customer', 'active', null, 0],
      ['usr_cust_other2', 'Rohan Kulkarni', 'rohan.k@example.in', '+91 98450 33445', 'customer', 'active', null, 0],
      ['usr_prov_1', 'Vikram Rao', 'ops@metroplaza.in', '+91 98861 44510', 'provider', 'active', 'prov_metro_plaza', 0],
      ['usr_prov_2', 'Lakshmi Narayanan', 'lakshmi@srilakshmipark.in', '+91 97402 88910', 'provider', 'active', 'prov_sri_lakshmi', 0],
      ['usr_prov_3', 'Siddharth Shetty', 'dispatch@blrmobility.in', '+91 99001 77231', 'provider', 'active', 'prov_central_hub', 0],
      ['usr_admin_1', 'Kavya Nair', 'kavya.admin@parkease.in', '+91 80 4120 9900', 'admin', 'active', null, 1],
    ] as const;

    for (const [id, name, email, phone, role, status, providerId, mfa] of users) {
      insertUser.run(id, name, email, phone, demoPasswordHash, role, status, providerId, mfa, nowIso, nowIso);
    }

    const insertProvider = db.sqlite.prepare(`
      INSERT INTO provider_profiles (id, userId, businessName, ownerName, contactPhone, contactEmail, facilityType, status, submittedAt, reviewReason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertProvider.run(
      'prov_metro_plaza',
      'usr_prov_1',
      'Metro Plaza Ops',
      'Vikram Rao',
      '+91 98861 44510',
      'ops@metroplaza.in',
      'commercial',
      'approved',
      '2026-11-10T09:30:00.000Z',
      'Commercial lease and municipal trade permit verified.'
    );
    insertProvider.run(
      'prov_sri_lakshmi',
      'usr_prov_2',
      'Sri Lakshmi Properties',
      'Lakshmi Narayanan',
      '+91 97402 88910',
      'lakshmi@srilakshmipark.in',
      'residential',
      'pending',
      '2026-12-01T14:15:00.000Z',
      null
    );
    insertProvider.run(
      'prov_central_hub',
      'usr_prov_3',
      'Bengaluru Mobility Hubs',
      'Siddharth Shetty',
      '+91 99001 77231',
      'dispatch@blrmobility.in',
      'commercial',
      'approved',
      '2026-11-04T11:00:00.000Z',
      'Multi-level facility inspection completed.'
    );

    const insertListing = db.sqlite.prepare(`
      INSERT INTO parking_listings (
        id, refCode, providerId, providerName, name, area, address, city, landmark, distanceMeters,
        mapPositionJson, facilityKind, facilityLabel, description, totalCapacity, pricePerHourInr,
        operatingHoursJson, supportedVehiclesJson, maxHeightMeters, cancellationCutoffHours,
        accessInstructions, securityNotes, highlightsJson, imageUrl, approvalStatus, reviewReason,
        isActive, instantConfirm, rating, reviewCount, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedListings = [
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
        isActive: 1,
        instantConfirm: 1,
        rating: 4.8,
        reviewCount: 42,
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
        maxHeightMeters: null,
        cancellationCutoffHours: 1,
        accessInstructions:
          'Turn left immediately after the CMH signal into the stone-paved courtyard. Present your booking reference at the security desk.',
        securityNotes:
          'Perimeter lighting and daytime attendant provided by operator. No overnight storage beyond 10:00 PM closing.',
        highlights: ['Ground-level entry', 'Shaded canopy', 'Attendant on site'],
        imageUrl: '/src/assets/images/lot_koramangala_courtyard_1796286965756.jpg',
        approvalStatus: 'approved',
        reviewReason: null,
        isActive: 1,
        instantConfirm: 1,
        rating: 4.5,
        reviewCount: 19,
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
        reviewReason: null,
        isActive: 1,
        instantConfirm: 1,
        rating: 4.7,
        reviewCount: 64,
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
        maxHeightMeters: null,
        cancellationCutoffHours: 1,
        accessInstructions:
          'Enter via Annex Gate B opposite the metro skywalk. Park in bays numbered V-01 through V-40.',
        securityNotes:
          'Gated campus perimeter with shift guards. ParkEase is a discovery marketplace and does not provide custody or insurance.',
        highlights: ['Solar canopy shade', '40 total bays', 'Near Purple Line Metro'],
        imageUrl: '/src/assets/images/lot_whitefield_techpark_1796286967201.jpg',
        approvalStatus: 'approved',
        reviewReason: null,
        isActive: 1,
        instantConfirm: 1,
        rating: 4.6,
        reviewCount: 31,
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
        reviewReason: null,
        isActive: 1,
        instantConfirm: 1,
        rating: 4.9,
        reviewCount: 15,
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
        maxHeightMeters: null,
        cancellationCutoffHours: 1,
        accessInstructions: 'Enter from the side lane adjacent to 12th Main Cross. Caretaker opens sliding gate.',
        securityNotes: 'Fenced courtyard with night floodlights.',
        highlights: ['8 marked bays', 'Side lane entry'],
        imageUrl: '/src/assets/images/lot_koramangala_courtyard_1796286965756.jpg',
        approvalStatus: 'pending_review',
        reviewReason: null,
        isActive: 0,
        instantConfirm: 1,
        rating: 0,
        reviewCount: 0,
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
        maxHeightMeters: null,
        cancellationCutoffHours: 1,
        accessInstructions: 'Ring bell at Security Gate A and confirm last 4 digits of booking ref.',
        securityNotes: 'Manual gate latch; owner lives on premises.',
        highlights: ['Quiet street', '4 dedicated bays'],
        imageUrl: '/src/assets/images/lot_hsr_residential_1796286967825.jpg',
        approvalStatus: 'pending_review',
        reviewReason: null,
        isActive: 0,
        instantConfirm: 1,
        rating: 0,
        reviewCount: 0,
      },
    ];

    for (const l of seedListings) {
      insertListing.run(
        l.id,
        l.refCode,
        l.providerId,
        l.providerName,
        l.name,
        l.area,
        l.address,
        l.city,
        l.landmark,
        l.distanceMeters,
        JSON.stringify(l.mapPosition),
        l.facilityKind,
        l.facilityLabel,
        l.description,
        l.totalCapacity,
        l.pricePerHourInr,
        JSON.stringify(l.operatingHours),
        JSON.stringify(l.supportedVehicles),
        l.maxHeightMeters,
        l.cancellationCutoffHours,
        l.accessInstructions,
        l.securityNotes,
        JSON.stringify(l.highlights),
        l.imageUrl,
        l.approvalStatus,
        l.reviewReason,
        l.isActive,
        l.instantConfirm,
        l.rating,
        l.reviewCount,
        nowIso,
        nowIso
      );
    }

    db.sqlite
      .prepare(
        `INSERT INTO availability_blocks (id, listingId, providerId, startIso, endIso, blockedSpaces, reason, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'blk_1',
        'lst_cmh_courtyard',
        'prov_metro_plaza',
        defaultWin.arrivalIso,
        defaultWin.departureIso,
        2,
        'Canopy lighting maintenance in Bays 7–8',
        '2026-12-03T06:30:00.000Z'
      );

    const insertVehicle = db.sqlite.prepare(
      `INSERT INTO vehicles (id, customerId, type, registrationNumber, nickname, createdAt) VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertVehicle.run('veh_1', 'usr_cust_1', 'sedan', 'KA 03 MG 4821', 'Honda City (White)', nowIso);
    insertVehicle.run('veh_2', 'usr_cust_1', 'two_wheeler', 'KA 05 JH 2190', 'Ather 450X', nowIso);

    const insertBooking = db.sqlite.prepare(`
      INSERT INTO bookings (
        id, reference, customerId, customerName, listingId, providerId, listingName, listingArea,
        listingAddress, listingImageUrl, vehicleType, vehicleReg, startIso, endIso, durationHours,
        hourlyRate, baseAmount, platformFee, gstAmount, totalAmount, cancellationPolicyText,
        cancellationCutoffHours, accessInstructions, status, paymentStatus, paymentMethod,
        paymentReference, idempotencyKey, holdExpiresAt, createdAt, checkInAt, checkInActor,
        completedAt, completedActor, cancelledAt, cancelledBy, cancellationReason, refundEligibility
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertBooking.run(
      'bk_8492',
      'PK-2026-8492',
      'usr_cust_1',
      'Arjun Mehta',
      'lst_100ft_plaza',
      'prov_metro_plaza',
      '100ft Rd Metro Plaza',
      'Indiranagar',
      '742, 100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
      '/src/assets/images/lot_indiranagar_plaza_1796286965953.jpg',
      'sedan',
      'KA 03 MG 4821',
      defaultWin.arrivalIso,
      defaultWin.departureIso,
      4,
      60,
      240,
      15,
      2.7,
      257.7,
      'Free cancellation up to 1 hour before arrival time.',
      1,
      'Enter via Gate 2 on 100ft Rd next to the commercial lobby ramp. Show booking reference PK-2026-8492 to the attendant.',
      'confirmed',
      'paid',
      'upi',
      'PAY-UPI-994021',
      'idem_seed_8492',
      null,
      '2026-12-03T07:15:00.000Z',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null
    );

    insertBooking.run(
      'bk_8499',
      'PK-2026-8499',
      'usr_cust_other',
      'Priya Subramanian',
      'lst_cmh_courtyard',
      'prov_metro_plaza',
      'CMH Road Courtyard Lot',
      'Indiranagar',
      '118, CMH Road, Near Indiranagar Metro East Exit, Bengaluru 560038',
      '/src/assets/images/lot_koramangala_courtyard_1796286965756.jpg',
      'sedan',
      'KA 01 MJ 9012',
      defaultWin.arrivalIso,
      defaultWin.departureIso,
      4,
      40,
      160,
      15,
      2.7,
      177.7,
      'Free cancellation up to 1 hour before arrival time.',
      1,
      'Present reference PK-2026-8499 at the courtyard desk.',
      'confirmed',
      'paid',
      'card',
      'PAY-CRD-772109',
      'idem_seed_8499',
      null,
      '2026-12-03T08:02:00.000Z',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null
    );

    insertBooking.run(
      'bk_8410',
      'PK-2026-8410',
      'usr_cust_other2',
      'Rohan Kulkarni',
      'lst_domlur_hub',
      'prov_central_hub',
      'Domlur Flyover Hub',
      'MG Road',
      '24, Old Airport Road, Near Domlur Flyover Ramp, Bengaluru 560071',
      '/src/assets/images/lot_mg_road_tower_1796286967394.jpg',
      'suv',
      'KA 04 NW 3318',
      defaultWin.arrivalIso,
      defaultWin.departureIso,
      3,
      80,
      240,
      15,
      2.7,
      257.7,
      'Free cancellation up to 2 hours before arrival time.',
      2,
      'Use Lane 1 at main booth.',
      'reconciliation_required',
      'paid',
      'upi',
      'PAY-UPI-991044',
      'idem_seed_8410',
      null,
      '2026-12-03T04:40:00.000Z',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null
    );

    insertBooking.run(
      'bk_7910',
      'PK-2026-7910',
      'usr_cust_1',
      'Arjun Mehta',
      'lst_domlur_hub',
      'prov_central_hub',
      'Domlur Flyover Hub',
      'MG Road',
      '24, Old Airport Road, Near Domlur Flyover Ramp, Bengaluru 560071',
      '/src/assets/images/lot_mg_road_tower_1796286967394.jpg',
      'sedan',
      'KA 03 MG 4821',
      '2026-11-28T04:30:00.000Z',
      '2026-11-28T07:30:00.000Z',
      3,
      80,
      240,
      15,
      2.7,
      257.7,
      'Free cancellation up to 2 hours before arrival time.',
      2,
      'Use Lane 1 marked Reserved Bookings.',
      'completed',
      'paid',
      'upi',
      'PAY-UPI-883412',
      'idem_seed_7910',
      null,
      '2026-11-27T18:10:00.000Z',
      '2026-11-28T04:35:00.000Z',
      'Siddharth Shetty',
      '2026-11-28T07:28:00.000Z',
      'Siddharth Shetty',
      null,
      null,
      null,
      null
    );

    insertBooking.run(
      'bk_7604',
      'PK-2026-7604',
      'usr_cust_1',
      'Arjun Mehta',
      'lst_cmh_courtyard',
      'prov_metro_plaza',
      'CMH Road Courtyard Lot',
      'Indiranagar',
      '118, CMH Road, Near Indiranagar Metro East Exit, Bengaluru 560038',
      '/src/assets/images/lot_koramangala_courtyard_1796286965756.jpg',
      'sedan',
      'KA 03 MG 4821',
      '2026-11-22T10:30:00.000Z',
      '2026-11-22T12:30:00.000Z',
      2,
      40,
      80,
      15,
      2.7,
      97.7,
      'Free cancellation up to 1 hour before arrival time.',
      1,
      'Present reference at security desk.',
      'cancelled',
      'refunded',
      'upi',
      'PAY-UPI-771002',
      'idem_seed_7604',
      null,
      '2026-11-21T16:20:00.000Z',
      null,
      null,
      null,
      null,
      '2026-11-22T08:15:00.000Z',
      'Arjun Mehta',
      'Change in travel plan',
      'Full refund ₹97.70 processed via UPI'
    );

    const insertReview = db.sqlite.prepare(
      `INSERT INTO reviews (id, listingId, bookingId, customerId, customerName, rating, comment, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertReview.run(
      'rev_1',
      'lst_100ft_plaza',
      'bk_past_1',
      'usr_cust_other',
      'Deepak Hegde',
      5,
      'Clean basement markings and the attendant checked my booking reference in 20 seconds.',
      '2026-11-29T13:00:00.000Z'
    );
    insertReview.run(
      'rev_2',
      'lst_100ft_plaza',
      'bk_past_2',
      'usr_cust_other2',
      'Sneha Iyer',
      5,
      'Easy exit onto 100ft Rd and accurate clearance for mid-size SUVs.',
      '2026-11-25T16:40:00.000Z'
    );
    insertReview.run(
      'rev_3',
      'lst_domlur_hub',
      'bk_7910',
      'usr_cust_1',
      'Arjun Mehta',
      5,
      'Smooth 24/7 entry even early morning. Reserved lane was clear.',
      '2026-11-28T09:00:00.000Z'
    );

    db.sqlite
      .prepare(
        `INSERT INTO support_cases (id, trackingRef, bookingReference, listingId, reporterId, reporterName, category, message, status, resolutionNotes, assignedTo, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'sup_1',
        'SUP-2026-304',
        'PK-2026-8410',
        'lst_domlur_hub',
        'usr_cust_other2',
        'Rohan Kulkarni',
        'payment_dispute',
        'UPI debited ₹257.70 after browser refreshed during checkout; booking still shows reconciliation needed.',
        'open',
        null,
        'Kavya Nair',
        '2026-12-03T04:52:00.000Z',
        '2026-12-03T04:52:00.000Z'
      );

    const insertAudit = db.sqlite.prepare(
      `INSERT INTO audit_events (id, timestamp, actorId, actorName, actorRole, action, target, reason, correlationId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertAudit.run(
      'aud_1',
      '2026-12-03T06:12:00.000Z',
      'usr_admin_1',
      'kavya.admin',
      'admin',
      'listing.approved',
      'LST-2041 (100ft Rd Metro Plaza)',
      'Verified facility photos, gate instructions, and 24-bay layout.',
      'corr_9a4e102'
    );
    insertAudit.run(
      'aud_2',
      '2026-12-03T04:55:00.000Z',
      'usr_admin_1',
      'kavya.admin',
      'admin',
      'payment.flagged_reconcile',
      'PK-2026-8410 (PAY-UPI-991044)',
      'Late gateway webhook received after 10-min hold window; queued for ops confirmation or refund.',
      'corr_8b1c440'
    );
  });
}
