# ParkEase — Input Validation Rules

All untrusted request inputs (`body`, `query`, `params`) are validated before controller execution.

- **Auth:**
  - `email`: required string, trimmed, lowercased, valid email format, max 254 chars.
  - `password`: required string, min 6 chars, max 128 chars.
  - `name` / `ownerName` / `businessName`: required trimmed string, 2–120 chars.
  - `phone`: required trimmed string, 8–20 chars, digits/spaces/`+`/`-`.
  - `facilityType`: enum `['commercial', 'residential']`.
- **Vehicles:**
  - `type`: enum `['two_wheeler', 'sedan', 'suv']`.
  - `registrationNumber`: matches `/^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{3,4}$/` (case-insensitive, normalized uppercase).
  - `nickname`: optional string, max 60 chars.
- **Listings:**
  - `name`: 2–120 chars; `area`: 2–80 chars; `address`: 5–240 chars; `accessInstructions`: 5–500 chars.
  - `totalCapacity`: positive integer (`>= 1`, `<= 10000`).
  - `pricePerHourInr`: finite number `> 0`, `<= 10000`.
  - `openHour` / `closeHour`: `0 <= openHour < closeHour <= 24`.
  - `supportedVehicles`: non-empty array of valid `VehicleType`.
  - `facilityKind`: enum `['covered_basement', 'shaded_courtyard', 'multi_level', 'solar_carport', 'residential_stilt']`.
- **Bookings & Holds:**
  - `listingId`: required non-empty string.
  - `arrivalIso` / `departureIso`: valid ISO-8601 timestamps; `departure > arrival`; duration `>= 30 min`.
  - `vehicleType`: valid `VehicleType`.
  - `paymentMethod`: enum `['upi', 'card']`.
  - `acceptedPolicy`: must be `true` at checkout.
- **Admin Actions:**
  - `reason` / `notes`: required trimmed string, 3–500 chars.
  - `decision`: valid status enum per endpoint.
- **Support & Reviews:**
  - `category`: enum `['space_unavailable', 'access_issue', 'payment_dispute', 'listing_inaccuracy', 'other']`.
  - `message`: required trimmed string, 5–1000 chars.
  - `rating`: integer `1..5`; `comment`: 3–1000 chars.
