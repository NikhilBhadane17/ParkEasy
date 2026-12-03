import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Car,
  CheckCircle2,
  Clock,
  List,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Truck,
  Bike,
  WifiOff,
} from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { VehicleType } from '../types/parkease';
import {
  computeListingAvailability,
  computePriceBreakdown,
  formatInr,
  formatTimeWindow,
  toLocalInputValue,
  VEHICLE_LABELS,
} from '../utils/availability';
import { FacilityImage } from './FacilityImage';

const POPULAR_AREAS = ['All', 'Indiranagar', 'Koramangala', 'MG Road', 'Whitefield'];

const VEHICLE_OPTIONS: { value: VehicleType; label: string; icon: React.ReactNode }[] = [
  { value: 'sedan', label: 'Hatchback / Sedan', icon: <Car className="w-4 h-4" aria-hidden="true" /> },
  { value: 'two_wheeler', label: '2-Wheeler', icon: <Bike className="w-4 h-4" aria-hidden="true" /> },
  { value: 'suv', label: 'SUV', icon: <Truck className="w-4 h-4" aria-hidden="true" /> },
];

export const SearchView: React.FC = () => {
  const { listings, bookings, blocks, filters, setFilters, navigate } = useParkEase();
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [simulateMapOutage, setSimulateMapOutage] = useState(false);
  const [selectedMapListingId, setSelectedMapListingId] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const windowValid = useMemo(() => {
    const s = new Date(filters.arrivalIso).getTime();
    const e = new Date(filters.departureIso).getTime();
    return !Number.isNaN(s) && !Number.isNaN(e) && e > s;
  }, [filters.arrivalIso, filters.departureIso]);

  const approvedListings = useMemo(() => {
    return listings
      .filter((l) => l.approvalStatus === 'approved' && l.isActive)
      .map((listing) => {
        const availability = computeListingAvailability(
          listing,
          filters.arrivalIso,
          filters.departureIso,
          bookings,
          blocks
        );
        const price = computePriceBreakdown(listing, filters.arrivalIso, filters.departureIso);
        return { listing, availability, price };
      })
      .filter(({ listing, availability }) => {
        if (!listing.supportedVehicles.includes(filters.vehicleType)) return false;
        if (filters.area !== 'All' && listing.area.toLowerCase() !== filters.area.toLowerCase()) {
          return false;
        }
        if (filters.maxPriceInr !== null && listing.pricePerHourInr > filters.maxPriceInr) {
          return false;
        }
        if (
          filters.onlyCovered &&
          listing.facilityKind !== 'covered_basement' &&
          listing.facilityKind !== 'multi_level' &&
          listing.facilityKind !== 'residential_stilt'
        ) {
          return false;
        }
        if (filters.query.trim()) {
          const q = filters.query.trim().toLowerCase();
          // Ignore generic city suffix when matching
          const terms = q
            .replace(/,?\s*bengaluru/g, '')
            .split(/[\s,]+/)
            .filter((t) => t.length > 2);
          if (terms.length > 0) {
            const haystack = `${listing.name} ${listing.area} ${listing.address} ${listing.landmark}`.toLowerCase();
            const matchesAny = terms.some((term) => haystack.includes(term));
            if (!matchesAny && filters.area === 'All') return false;
          }
        }
        // Keep listings visible even if outside hours or full so user sees accurate capacity status,
        // unless window itself is invalid
        return availability.validWindow || !windowValid ? true : true;
      })
      .sort((a, b) => {
        if (filters.sortBy === 'price_asc') {
          return a.listing.pricePerHourInr - b.listing.pricePerHourInr;
        }
        if (filters.sortBy === 'distance_asc') {
          return a.listing.distanceMeters - b.listing.distanceMeters;
        }
        // Recommended: open spaces first, then distance
        if (a.availability.availableSpaces > 0 && b.availability.availableSpaces === 0) return -1;
        if (a.availability.availableSpaces === 0 && b.availability.availableSpaces > 0) return 1;
        return a.listing.distanceMeters - b.listing.distanceMeters;
      });
  }, [listings, bookings, blocks, filters, windowValid]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const s = new Date(filters.arrivalIso).getTime();
    const d = new Date(filters.departureIso).getTime();
    if (Number.isNaN(s) || Number.isNaN(d) || d <= s) {
      setSearchError('Departure time must be later than arrival time.');
      return;
    }
    setSearchError(null);
    const el = document.getElementById('results-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleAreaSelect = (area: string) => {
    setFilters((prev) => ({
      ...prev,
      area,
      query: area === 'All' ? '' : `${area}, Bengaluru`,
    }));
  };

  const resetAllFilters = () => {
    setFilters((prev) => ({
      ...prev,
      query: '',
      area: 'All',
      maxPriceInr: null,
      onlyCovered: false,
      sortBy: 'recommended',
    }));
    setSearchError(null);
  };

  const activeHeadingLocation =
    filters.area !== 'All'
      ? filters.area
      : filters.query.trim()
      ? filters.query.replace(/,?\s*bengaluru/gi, '').trim()
      : 'Bengaluru';

  const selectedMapItem = approvedListings.find(
    (item) => item.listing.id === (selectedMapListingId || approvedListings[0]?.listing.id)
  );

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
      {/* Hero & Search Form */}
      <section aria-labelledby="search-heading" className="flex flex-col gap-5">
        <div className="flex flex-col gap-2 max-w-2xl">
          <h1
            id="search-heading"
            className="font-display text-3xl sm:text-[40px] sm:leading-[48px] font-bold tracking-tight text-on-surface text-balance"
          >
            Reserve parking before you arrive
          </h1>
          <p className="text-base text-on-surface-muted leading-relaxed">
            Compare admin-approved spaces, live time-window availability, and upfront INR pricing across Bengaluru.
          </p>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="bg-surface-card border border-outline-variant rounded-2xl p-5 shadow-sm flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <label className="md:col-span-5 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-muted">Destination or landmark</span>
              <div className="relative flex items-center">
                <MapPin className="w-4 h-4 text-primary absolute left-3.5 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={filters.query}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, query: e.target.value, area: 'All' }))
                  }
                  placeholder="Enter area, metro station, or landmark"
                  className="w-full rounded-lg border border-outline-variant bg-surface-card pl-10 pr-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </div>
            </label>

            <label className="md:col-span-2 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-muted">Arrival</span>
              <input
                type="datetime-local"
                value={toLocalInputValue(filters.arrivalIso)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) setFilters((prev) => ({ ...prev, arrivalIso: new Date(val).toISOString() }));
                }}
                className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2.5 text-sm text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </label>

            <label className="md:col-span-2 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-muted">Departure</span>
              <input
                type="datetime-local"
                value={toLocalInputValue(filters.departureIso)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) setFilters((prev) => ({ ...prev, departureIso: new Date(val).toISOString() }));
                }}
                className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2.5 text-sm text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </label>

            <div className="md:col-span-3">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>Find Parking</span>
              </button>
            </div>
          </div>

          {searchError && (
            <div
              role="alert"
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-error-bg text-error-fg text-sm font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{searchError}</span>
            </div>
          )}

          {/* Vehicle Type Segmented Control & Quick Area Filters */}
          <div className="pt-3.5 border-t border-outline-variant flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-medium text-on-surface-muted">Vehicle type:</span>
              <div
                role="group"
                aria-label="Vehicle type"
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-muted"
              >
                {VEHICLE_OPTIONS.map((opt) => {
                  const active = filters.vehicleType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilters((prev) => ({ ...prev, vehicleType: opt.value }))}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-surface-card text-primary shadow-sm'
                          : 'text-on-surface-muted hover:text-on-surface'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-medium text-on-surface-muted mr-1">Area:</span>
              {POPULAR_AREAS.map((area) => {
                const active = filters.area === area;
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => handleAreaSelect(area)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-card text-on-surface-muted border-outline-variant hover:bg-surface-muted hover:text-on-surface'
                    }`}
                  >
                    {area}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </section>

      {/* Results Header & Filter Toolbar */}
      <section id="results-section" aria-labelledby="results-heading" className="flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 id="results-heading" className="font-display text-xl font-semibold text-on-surface">
              Approved spaces near {activeHeadingLocation || 'Bengaluru'}
            </h2>
            <p className="text-sm text-on-surface-muted tabular-nums">
              {approvedListings.length} listing{approvedListings.length === 1 ? '' : 's'} for{' '}
              {VEHICLE_LABELS[filters.vehicleType]} · {formatTimeWindow(filters.arrivalIso, filters.departureIso)}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center p-1 rounded-lg bg-surface-muted">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                <List className="w-3.5 h-3.5" aria-hidden="true" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'map'
                    ? 'bg-surface-card text-on-surface shadow-sm'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Map</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowFiltersPanel((prev) => !prev)}
              aria-expanded={showFiltersPanel}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showFiltersPanel || filters.maxPriceInr !== null || filters.onlyCovered
                  ? 'border-primary bg-primary-tint text-primary'
                  : 'border-outline-variant bg-surface-card text-on-surface hover:bg-surface-muted'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        {/* Expandable Filter Strip */}
        {showFiltersPanel && (
          <div className="bg-surface-card border border-outline-variant rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 text-sm text-on-surface">
                <span className="text-xs font-medium text-on-surface-muted">Max hourly rate:</span>
                <select
                  value={filters.maxPriceInr ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      maxPriceInr: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-card px-2.5 py-1.5 text-sm text-on-surface focus:border-primary outline-none"
                >
                  <option value="">Any price</option>
                  <option value="50">Up to ₹50/hr</option>
                  <option value="60">Up to ₹60/hr</option>
                  <option value="80">Up to ₹80/hr</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-sm text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.onlyCovered}
                  onChange={(e) => setFilters((prev) => ({ ...prev, onlyCovered: e.target.checked }))}
                  className="rounded border-outline-variant text-primary focus:ring-primary"
                />
                <span>Covered / sheltered bays only</span>
              </label>

              <label className="flex items-center gap-2 text-sm text-on-surface">
                <span className="text-xs font-medium text-on-surface-muted">Sort by:</span>
                <select
                  value={filters.sortBy}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      sortBy: e.target.value as 'recommended' | 'price_asc' | 'distance_asc',
                    }))
                  }
                  className="rounded-md border border-outline-variant bg-surface-card px-2.5 py-1.5 text-sm text-on-surface focus:border-primary outline-none"
                >
                  <option value="recommended">Recommended</option>
                  <option value="price_asc">Lowest price</option>
                  <option value="distance_asc">Nearest (approx.)</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        )}

        {/* Interactive Approximate Map View (with NFR-RES-01 Map Outage Fallback Demo) */}
        {viewMode === 'map' && (
          <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-on-surface">
                  Approximate Bengaluru Facility Locations
                </h3>
                <p className="text-xs text-on-surface-muted">
                  Map pins reflect approximate listing locations relative to local metro and road landmarks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimulateMapOutage((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-outline-variant text-xs font-medium text-on-surface-muted hover:bg-surface-muted cursor-pointer"
              >
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{simulateMapOutage ? 'Restore Map Display' : 'Test Map Degradation'}</span>
              </button>
            </div>

            {simulateMapOutage ? (
              <div className="rounded-xl bg-surface-muted p-6 flex flex-col gap-2 text-sm text-on-surface">
                <p className="font-semibold flex items-center gap-2 text-warning-fg">
                  <AlertCircle className="w-4 h-4 text-warning" aria-hidden="true" />
                  <span>Map service temporarily unavailable — using area &amp; address search</span>
                </p>
                <p className="text-on-surface-muted">
                  Per resilience policy, pins and distances are not fabricated during a geocoding outage. All approved listings below remain fully bookable by address.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-8 relative h-80 rounded-xl bg-surface-muted overflow-hidden border border-outline-variant">
                  {/* Clean architectural street grid */}
                  <svg
                    viewBox="0 0 800 360"
                    className="w-full h-full object-cover"
                    aria-label="Bengaluru parking areas schematic map"
                  >
                    <rect width="800" height="360" fill="#ECEEF0" />
                    <path d="M0 140 L800 120" stroke="#FFFFFF" strokeWidth="10" />
                    <path d="M0 245 L800 265" stroke="#FFFFFF" strokeWidth="8" />
                    <path d="M240 0 L260 360" stroke="#FFFFFF" strokeWidth="8" />
                    <path d="M470 0 L450 360" stroke="#FFFFFF" strokeWidth="10" />
                    <path d="M670 0 L680 360" stroke="#FFFFFF" strokeWidth="8" />
                    <text x="275" y="108" fill="#747686" fontSize="11" fontWeight="600">
                      MG Road / Trinity
                    </text>
                    <text x="465" y="108" fill="#747686" fontSize="11" fontWeight="600">
                      Indiranagar 100ft Rd
                    </text>
                    <text x="640" y="140" fill="#747686" fontSize="11" fontWeight="600">
                      Whitefield
                    </text>
                    <text x="415" y="290" fill="#747686" fontSize="11" fontWeight="600">
                      Koramangala
                    </text>
                  </svg>

                  {approvedListings.map(({ listing, availability }) => {
                    const isSelected = selectedMapItem?.listing.id === listing.id;
                    return (
                      <button
                        key={listing.id}
                        type="button"
                        onClick={() => setSelectedMapListingId(listing.id)}
                        style={{
                          left: `${listing.mapPosition.x}%`,
                          top: `${listing.mapPosition.y}%`,
                        }}
                        className={`-translate-x-1/2 -translate-y-1/2 absolute px-2.5 py-1 rounded-md font-mono text-xs font-semibold tabular-nums shadow-sm transition-transform duration-150 cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? 'bg-primary text-on-primary scale-105 z-10'
                            : availability.availableSpaces > 0
                            ? 'bg-surface-card text-on-surface border border-outline-variant hover:border-primary'
                            : 'bg-surface-muted text-on-surface-muted border border-outline-variant'
                        }`}
                      >
                        {formatInr(listing.pricePerHourInr)}/hr
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-4 flex flex-col justify-between bg-surface-muted rounded-xl p-4 gap-4">
                  {selectedMapItem ? (
                    <>
                      <div className="flex flex-col gap-3">
                        <div className="aspect-video rounded-lg overflow-hidden bg-surface-card">
                          <FacilityImage
                            src={selectedMapItem.listing.imageUrl}
                            alt={selectedMapItem.listing.name}
                            title={selectedMapItem.listing.name}
                          />
                        </div>
                        <div>
                          <h4 className="font-display text-base font-semibold text-on-surface">
                            {selectedMapItem.listing.name}
                          </h4>
                          <p className="text-xs text-on-surface-muted mt-0.5">
                            {selectedMapItem.listing.area} · ~{selectedMapItem.listing.distanceMeters} m approx.
                          </p>
                        </div>
                        <div className="flex items-center justify-between text-sm pt-2 border-t border-outline-variant">
                          <span className="font-mono font-semibold text-on-surface tabular-nums">
                            {formatInr(selectedMapItem.listing.pricePerHourInr)}/hr
                          </span>
                          <span
                            className={`text-xs font-semibold tabular-nums ${
                              selectedMapItem.availability.availableSpaces > 0
                                ? 'text-success-fg'
                                : 'text-error-fg'
                            }`}
                          >
                            {selectedMapItem.availability.validWindow
                              ? `${selectedMapItem.availability.availableSpaces} open`
                              : selectedMapItem.availability.windowError}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          navigate({ page: 'listing', listingId: selectedMapItem.listing.id })
                        }
                        className="w-full py-2.5 px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Inspect &amp; Reserve
                      </button>
                    </>
                  ) : (
                    <p className="text-sm text-on-surface-muted">No matching listings on map.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Empty State or 3-Column Listing Cards */}
        {approvedListings.length === 0 ? (
          <div className="bg-surface-card border border-outline-variant rounded-2xl p-10 text-center flex flex-col items-center gap-3">
            <Search className="w-8 h-8 text-on-surface-muted" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-on-surface">
              No approved parking spaces match these filters
            </h3>
            <p className="text-sm text-on-surface-muted max-w-md">
              Try clearing your area or price filters, switching vehicle categories, or choosing another arrival window.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-2 px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-hover cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            {approvedListings.map(({ listing, availability, price }) => {
              const isAvailable = availability.validWindow && availability.availableSpaces > 0;
              const isLow = availability.validWindow && availability.availableSpaces > 0 && availability.availableSpaces <= 3;

              return (
                <article
                  key={listing.id}
                  className="bg-surface-card border border-outline-variant rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-150 flex flex-col"
                >
                  <div className="aspect-video bg-surface-muted overflow-hidden">
                    <FacilityImage
                      src={listing.imageUrl}
                      alt={`${listing.facilityLabel} at ${listing.name}`}
                      title={listing.name}
                    />
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-3">
                      {/* Clean unboxed availability status line */}
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                        {!availability.validWindow ? (
                          <span className="inline-flex items-center gap-1.5 text-error">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{availability.windowError}</span>
                          </span>
                        ) : availability.availableSpaces === 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-error">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Full for selected window</span>
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1.5 text-warning">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="tabular-nums">
                              {availability.availableSpaces} space{availability.availableSpaces === 1 ? '' : 's'} left
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-success">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="tabular-nums">
                              {availability.availableSpaces} of {availability.totalCapacity} spaces open
                            </span>
                          </span>
                        )}

                        {listing.reviewCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-on-surface-muted tabular-nums shrink-0">
                            <Sparkles className="w-3 h-3 text-secondary" aria-hidden="true" />
                            <span>
                              {listing.rating.toFixed(1)} ({listing.reviewCount})
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-semibold text-on-surface leading-snug">
                            {listing.name}
                          </h3>
                          <p className="text-sm text-on-surface-muted mt-0.5">
                            {listing.area} · ~{listing.distanceMeters} m approx.
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono text-sm font-semibold text-on-surface tabular-nums block">
                            {formatInr(listing.pricePerHourInr)}/hr
                          </span>
                          <span className="font-mono text-xs text-on-surface-muted tabular-nums">
                            {formatInr(price.baseAmount)} est.
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-on-surface-muted leading-relaxed">
                        {listing.facilityLabel} · {listing.supportedVehicles.map((v) => (v === 'two_wheeler' ? '2W' : v === 'sedan' ? 'Sedan' : 'SUV')).join(', ')} · {listing.operatingHours.label}
                      </p>
                    </div>

                    <div className="pt-3.5 border-t border-outline-variant flex items-center justify-between gap-3">
                      <span className="text-xs text-on-surface-muted">
                        Free cancel up to {listing.cancellationCutoffHours}h
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'listing', listingId: listing.id })}
                        className={`inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                          isAvailable
                            ? 'bg-primary text-on-primary hover:bg-primary-hover'
                            : 'bg-surface-muted text-on-surface hover:bg-surface-subtle'
                        }`}
                      >
                        {isAvailable ? 'Reserve Space' : 'View Details'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <p className="text-xs text-on-surface-muted leading-relaxed">
          Only admin-approved, active listings with live time-window capacity are shown. Distances are approximate. Facility rules and access security are provided by the operator; ParkEase does not insure parked vehicles.
        </p>
      </section>
    </div>
  );
};
