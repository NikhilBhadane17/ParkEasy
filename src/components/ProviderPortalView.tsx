import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { ParkingListing, VehicleType } from '../types/parkease';
import {
  computeListingAvailability,
  formatInr,
  formatTimeWindow,
  toLocalInputValue,
  VEHICLE_LABELS,
} from '../utils/availability';
import { getDefaultWindow } from '../data/seedData';

export const ProviderPortalView: React.FC = () => {
  const {
    currentUser,
    currentProviderProfile,
    listings,
    bookings,
    blocks,
    filters,
    createProviderListing,
    updateProviderListing,
    createAvailabilityBlock,
    removeAvailabilityBlock,
    updateProviderBookingStatus,
    navigate,
  } = useParkEase();

  const [showAddListing, setShowAddListing] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [editTarget, setEditTarget] = useState<ParkingListing | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add listing form state
  const [newName, setNewName] = useState('');
  const [newArea, setNewArea] = useState('Indiranagar');
  const [newAddress, setNewAddress] = useState('');
  const [newLandmark, setNewLandmark] = useState('');
  const [newCapacity, setNewCapacity] = useState('10');
  const [newPrice, setNewPrice] = useState('50');
  const [newVehicles, setNewVehicles] = useState<VehicleType[]>(['two_wheeler', 'sedan']);
  const [newInstructions, setNewInstructions] = useState('');

  // Edit listing state
  const [editCapacity, setEditCapacity] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editInstructions, setEditInstructions] = useState('');

  // Block capacity state
  const defaultWin = useMemo(() => getDefaultWindow(), []);
  const [blockListingId, setBlockListingId] = useState('');
  const [blockStartIso, setBlockStartIso] = useState(defaultWin.arrivalIso);
  const [blockEndIso, setBlockEndIso] = useState(defaultWin.departureIso);
  const [blockSpaces, setBlockSpaces] = useState('2');
  const [blockReason, setBlockReason] = useState('');

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-surface-muted flex items-center justify-center text-primary">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-on-surface">
          Provider Portal Sign-In Required
        </h1>
        <p className="text-sm text-on-surface-muted max-w-md">
          Sign in with a Parking Provider account to manage your tenant listings, capacity blocks, and arriving drivers.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth', redirectTo: 'provider' })}
          className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          Sign In as Provider
        </button>
      </div>
    );
  }

  if (currentUser.role !== 'provider' || !currentUser.providerId) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-4">
        <AlertCircle className="w-8 h-8 text-warning" />
        <h1 className="font-display text-xl font-bold text-on-surface">
          Access Restricted to Parking Providers
        </h1>
        <p className="text-sm text-on-surface-muted max-w-md">
          Signed in as {currentUser.name} ({currentUser.role}). Per tenant isolation rules, provider operations require a verified Provider account.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth', redirectTo: 'provider' })}
          className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          Switch to Provider Account
        </button>
      </div>
    );
  }

  // Tenant-scoped views (strictly filtered by currentUser.providerId)
  const tenantId = currentUser.providerId;
  const tenantListings = listings.filter((l) => l.providerId === tenantId);
  const tenantBookings = bookings.filter((b) => b.providerId === tenantId);
  const tenantBlocks = blocks.filter((bl) => bl.providerId === tenantId);

  const approvedListings = tenantListings.filter((l) => l.approvalStatus === 'approved' && l.isActive);
  const pendingCount = tenantListings.filter((l) => l.approvalStatus === 'pending_review').length;
  const activeBookings = tenantBookings.filter((b) =>
    ['confirmed', 'in_progress'].includes(b.status)
  );
  const openSpacesNow = approvedListings.reduce((sum, l) => {
    const avail = computeListingAvailability(
      l,
      filters.arrivalIso,
      filters.departureIso,
      bookings,
      blocks
    );
    return sum + avail.availableSpaces;
  }, 0);
  const totalApprovedCapacity = approvedListings.reduce((sum, l) => sum + l.totalCapacity, 0);

  const handleToggleVehicle = (v: VehicleType) => {
    setNewVehicles((prev) =>
      prev.includes(v) ? prev.filter((item) => item !== v) : [...prev, v]
    );
  };

  const handleCreateListing = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = createProviderListing({
      name: newName,
      area: newArea,
      address: newAddress,
      landmark: newLandmark,
      totalCapacity: Number(newCapacity),
      pricePerHourInr: Number(newPrice),
      openHour: 7,
      closeHour: 22,
      openLabel: '7:00 AM – 10:00 PM',
      supportedVehicles: newVehicles,
      accessInstructions: newInstructions,
      securityNotes:
        'Operator-managed entry gate. ParkEase does not guarantee vehicle safety or insurance.',
      facilityKind: 'shaded_courtyard',
      facilityLabel: 'Shaded courtyard',
    });
    if (!res.ok || !res.data) {
      setErrorMsg(res.error || 'Could not submit listing.');
      return;
    }
    setShowAddListing(false);
    setNewName('');
    setNewAddress('');
    setNewLandmark('');
    setNewInstructions('');
    setNotice(
      `Listing ${res.data.refCode} (${res.data.name}) submitted with Pending Review status. An admin must approve it before customers can book.`
    );
  };

  const openEditModal = (listing: ParkingListing) => {
    setEditTarget(listing);
    setEditCapacity(String(listing.totalCapacity));
    setEditPrice(String(listing.pricePerHourInr));
    setEditInstructions(listing.accessInstructions);
    setErrorMsg(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setErrorMsg(null);
    const res = updateProviderListing(editTarget.id, {
      totalCapacity: Number(editCapacity),
      pricePerHourInr: Number(editPrice),
      accessInstructions: editInstructions,
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Update failed.');
      return;
    }
    setEditTarget(null);
    setNotice('Listing updated. Material changes to instructions or title return live listings to Admin Review.');
  };

  const handleCreateBlock = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const targetListingId = blockListingId || tenantListings[0]?.id;
    if (!targetListingId) return;
    const res = createAvailabilityBlock({
      listingId: targetListingId,
      startIso: blockStartIso,
      endIso: blockEndIso,
      blockedSpaces: Number(blockSpaces),
      reason: blockReason,
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not create capacity block.');
      return;
    }
    setShowBlockModal(false);
    setBlockReason('');
    setNotice('Availability block created and subtracted from live customer capacity.');
  };

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface">
            {currentProviderProfile?.businessName || 'Provider Operations'}
          </h1>
          <p className="text-sm text-on-surface-muted mt-0.5">
            Tenant-scoped workspace · Manage approved capacity, availability blocks, and arriving drivers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={tenantListings.length === 0}
            onClick={() => {
              setBlockListingId(tenantListings[0]?.id || '');
              setErrorMsg(null);
              setShowBlockModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-muted disabled:opacity-50 text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Ban className="w-4 h-4" aria-hidden="true" />
            <span>Block Capacity</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setShowAddListing(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add New Listing</span>
          </button>
        </div>
      </div>

      {/* Onboarding Approval Notice (FR-AUTH-03) */}
      {currentProviderProfile && currentProviderProfile.status !== 'approved' && (
        <div className="rounded-xl bg-warning-bg text-warning-fg p-4 flex items-start gap-3 text-sm">
          <Clock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Provider application status: {currentProviderProfile.status.toUpperCase()}
            </p>
            <p className="text-xs mt-0.5">
              You can draft and submit parking listings now. Listings remain hidden from driver search until an administrator approves both your provider profile and each listing.
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-success-bg text-success-fg px-4 py-3 text-sm font-medium flex items-center justify-between">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Metric Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-muted">Approved listings</span>
          <span className="font-display text-2xl font-bold text-on-surface tabular-nums">
            {approvedListings.length}
          </span>
        </div>
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-muted">Active bookings</span>
          <span className="font-display text-2xl font-bold text-on-surface tabular-nums">
            {activeBookings.length}
          </span>
        </div>
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-muted">Open spaces (window)</span>
          <span className="font-display text-2xl font-bold text-success tabular-nums">
            {openSpacesNow} / {totalApprovedCapacity}
          </span>
        </div>
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-muted">Pending admin review</span>
          <span className="font-display text-2xl font-bold text-warning tabular-nums">
            {pendingCount}
          </span>
        </div>
      </section>

      {/* Tenant Listings Table */}
      <section className="bg-surface-card border border-outline-variant rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            Your parking listings
          </h2>
          <span className="text-xs text-on-surface-muted tabular-nums">
            {tenantListings.length} listing{tenantListings.length === 1 ? '' : 's'}
          </span>
        </div>

        {tenantListings.length === 0 ? (
          <div className="p-8 text-center text-sm text-on-surface-muted">
            No listings created yet. Click &ldquo;Add New Listing&rdquo; to submit your first facility for review.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-muted border-b border-outline-variant text-xs font-medium text-on-surface-muted">
                  <th className="px-6 py-3">Listing</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Capacity</th>
                  <th className="px-6 py-3">Rate</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-sm">
                {tenantListings.map((l) => (
                  <tr key={l.id} className="hover:bg-surface-muted/40 transition-colors">
                    <td className="px-6 py-4">
                      <span className="font-display font-semibold text-on-surface block">
                        {l.name}
                      </span>
                      <span className="text-xs text-on-surface-muted">
                        {l.area} · {l.refCode}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {l.approvalStatus === 'approved' && l.isActive ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Approved · Live</span>
                        </span>
                      ) : l.approvalStatus === 'pending_review' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-warning">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Pending Review</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-error capitalize">
                          <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{l.approvalStatus.replace('_', ' ')}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-mono tabular-nums text-on-surface">
                      {l.totalCapacity} spaces
                    </td>
                    <td className="px-6 py-4 font-mono tabular-nums text-on-surface">
                      {formatInr(l.pricePerHourInr)}/hr
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {l.approvalStatus === 'approved' && (
                          <button
                            type="button"
                            onClick={() => navigate({ page: 'listing', listingId: l.id })}
                            className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-muted cursor-pointer"
                          >
                            View Public
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(l)}
                          className="px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-xs font-semibold cursor-pointer"
                        >
                          Edit Listing
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Availability Blocks & Upcoming Arrivals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upcoming Arrivals (7 cols) */}
        <section className="lg:col-span-7 bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            Reservations for your listings
          </h2>

          {tenantBookings.length === 0 ? (
            <p className="text-sm text-on-surface-muted">
              No reservations recorded for your facilities yet.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {tenantBookings.map((b) => (
                <div
                  key={b.id}
                  className="p-4 rounded-xl bg-surface-muted flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 font-mono text-xs text-on-surface-muted tabular-nums">
                      <span>{b.reference}</span>
                      <span>·</span>
                      <span className="capitalize font-semibold text-on-surface">
                        {b.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="font-display text-sm font-semibold text-on-surface mt-0.5">
                      {b.listingName} · {formatTimeWindow(b.startIso, b.endIso)}
                    </p>
                    <p className="text-xs text-on-surface-muted mt-0.5">
                      {VEHICLE_LABELS[b.vehicleType]} ({b.vehicleReg})
                      {b.checkInActor ? ` · Checked in by ${b.checkInActor}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {b.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => updateProviderBookingStatus(b.id, 'in_progress')}
                        className="px-3.5 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Check In Driver
                      </button>
                    )}
                    {(b.status === 'confirmed' || b.status === 'in_progress') && (
                      <button
                        type="button"
                        onClick={() => updateProviderBookingStatus(b.id, 'completed')}
                        className="px-3.5 py-2 rounded-lg border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-subtle text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Mark Completed
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Availability Blocks (5 cols) */}
        <section className="lg:col-span-5 bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-on-surface">
              Availability blocks
            </h2>
            <span className="text-xs text-on-surface-muted tabular-nums">
              {tenantBlocks.length} active
            </span>
          </div>

          {tenantBlocks.length === 0 ? (
            <p className="text-sm text-on-surface-muted">
              No blocked capacity windows. Use &ldquo;Block Capacity&rdquo; to reserve spaces for maintenance or offline events.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {tenantBlocks.map((blk) => {
                const l = tenantListings.find((item) => item.id === blk.listingId);
                return (
                  <div
                    key={blk.id}
                    className="p-3.5 rounded-xl bg-surface-muted flex items-start justify-between gap-3"
                  >
                    <div>
                      <span className="font-display text-sm font-semibold text-on-surface block">
                        {l?.name || blk.listingId} · {blk.blockedSpaces} space
                        {blk.blockedSpaces === 1 ? '' : 's'}
                      </span>
                      <span className="text-xs text-on-surface-muted tabular-nums block mt-0.5">
                        {formatTimeWindow(blk.startIso, blk.endIso)}
                      </span>
                      <span className="text-xs text-on-surface mt-1 block">{blk.reason}</span>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove block"
                      onClick={() => removeAvailabilityBlock(blk.id)}
                      className="p-1.5 text-on-surface-muted hover:text-error cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Add Listing Modal */}
      {showAddListing && (
        <div className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface-card border border-outline-variant rounded-2xl max-w-lg w-full p-6 shadow-lg flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Submit new parking listing
              </h2>
              <button
                type="button"
                onClick={() => setShowAddListing(false)}
                className="p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateListing} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Facility name</span>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. 12th Main Commercial Basement"
                  className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Area</span>
                  <select
                    value={newArea}
                    onChange={(e) => setNewArea(e.target.value)}
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                  >
                    <option value="Indiranagar">Indiranagar</option>
                    <option value="Koramangala">Koramangala</option>
                    <option value="MG Road">MG Road</option>
                    <option value="Whitefield">Whitefield</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Nearest landmark</span>
                  <input
                    type="text"
                    value={newLandmark}
                    onChange={(e) => setNewLandmark(e.target.value)}
                    placeholder="Metro or junction"
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Full street address</span>
                <input
                  type="text"
                  required
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Plot / Street, Bengaluru"
                  className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">
                    Total bookable spaces
                  </span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(e.target.value)}
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 font-mono text-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Hourly rate (₹)</span>
                  <input
                    type="number"
                    min={10}
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 font-mono text-sm text-on-surface"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Supported vehicles</span>
                <div className="flex flex-wrap gap-2">
                  {(['two_wheeler', 'sedan', 'suv'] as VehicleType[]).map((v) => {
                    const active = newVehicles.includes(v);
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => handleToggleVehicle(v)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          active
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-outline-variant bg-surface-card text-on-surface'
                        }`}
                      >
                        {VEHICLE_LABELS[v]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">
                  Gate &amp; arrival instructions
                </span>
                <textarea
                  rows={2}
                  required
                  value={newInstructions}
                  onChange={(e) => setNewInstructions(e.target.value)}
                  placeholder="Specify gate number, attendant check-in, or bay numbers..."
                  className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                />
              </label>

              {errorMsg && <p className="text-xs font-medium text-error">{errorMsg}</p>}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddListing(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                >
                  Submit for Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Listing Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4">
          <div className="bg-surface-card border border-outline-variant rounded-2xl max-w-md w-full p-6 shadow-lg flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Edit {editTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Total capacity</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(e.target.value)}
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 font-mono text-sm text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Rate (₹/hr)</span>
                  <input
                    type="number"
                    min={10}
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 font-mono text-sm text-on-surface"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">
                  Access instructions (changing sends live listing back to review)
                </span>
                <textarea
                  rows={3}
                  required
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                />
              </label>

              {errorMsg && <p className="text-xs font-medium text-error">{errorMsg}</p>}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Block Capacity Modal */}
      {showBlockModal && (
        <div className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4">
          <div className="bg-surface-card border border-outline-variant rounded-2xl max-w-md w-full p-6 shadow-lg flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Block unavailable capacity
              </h2>
              <button
                type="button"
                onClick={() => setShowBlockModal(false)}
                className="p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBlock} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Listing</span>
                <select
                  value={blockListingId}
                  onChange={(e) => setBlockListingId(e.target.value)}
                  className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                >
                  {tenantListings.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.totalCapacity} spaces)
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">From</span>
                  <input
                    type="datetime-local"
                    value={toLocalInputValue(blockStartIso)}
                    onChange={(e) => {
                      if (e.target.value) setBlockStartIso(new Date(e.target.value).toISOString());
                    }}
                    className="rounded-lg border border-outline-variant bg-surface-card px-2.5 py-2 text-xs text-on-surface tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-muted">Until</span>
                  <input
                    type="datetime-local"
                    value={toLocalInputValue(blockEndIso)}
                    onChange={(e) => {
                      if (e.target.value) setBlockEndIso(new Date(e.target.value).toISOString());
                    }}
                    className="rounded-lg border border-outline-variant bg-surface-card px-2.5 py-2 text-xs text-on-surface tabular-nums"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Spaces to block</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={blockSpaces}
                  onChange={(e) => setBlockSpaces(e.target.value)}
                  className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 font-mono text-sm text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-muted">Reason</span>
                <input
                  type="text"
                  required
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="e.g. Bay resurfacing or reserved guest event"
                  className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                />
              </label>

              {errorMsg && <p className="text-xs font-medium text-error">{errorMsg}</p>}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBlockModal(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                >
                  Apply Block
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
