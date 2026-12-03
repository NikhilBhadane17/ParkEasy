import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { formatInr, formatInrExact, VEHICLE_LABELS } from '../utils/availability';

export const AdminConsoleView: React.FC = () => {
  const {
    currentUser,
    listings,
    providers,
    bookings,
    users,
    supportCases,
    auditEvents,
    reviewListing,
    reviewProviderApplication,
    toggleListingSuspension,
    toggleUserSuspension,
    resolveSupportCase,
    reconcileBookingPayment,
    navigate,
  } = useParkEase();

  const [lookupQuery, setLookupQuery] = useState('');
  const [decisionModal, setDecisionModal] = useState<{
    kind: 'listing_review' | 'provider_review' | 'listing_suspend' | 'user_suspend' | 'support_resolve' | 'reconcile';
    id: string;
    title: string;
    actionLabel: string;
    decisionValue: string;
  } | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pendingListings = useMemo(
    () => listings.filter((l) => l.approvalStatus === 'pending_review'),
    [listings]
  );

  const pendingProviders = useMemo(
    () => providers.filter((p) => p.status === 'pending'),
    [providers]
  );

  const exceptionBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.status === 'reconciliation_required' || b.status === 'payment_pending'
      ),
    [bookings]
  );

  const openSupportCases = useMemo(
    () => supportCases.filter((c) => c.status !== 'resolved'),
    [supportCases]
  );

  const lookupResults = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    if (!q) return { bookings: bookings.slice(0, 4), listings: listings.slice(0, 4), users: [] };
    return {
      bookings: bookings.filter(
        (b) =>
          b.reference.toLowerCase().includes(q) ||
          b.paymentReference.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.listingName.toLowerCase().includes(q)
      ),
      listings: listings.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.refCode.toLowerCase().includes(q) ||
          l.providerName.toLowerCase().includes(q)
      ),
      users: users.filter(
        (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      ),
    };
  }, [lookupQuery, bookings, listings, users]);

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-surface-muted flex items-center justify-center text-primary">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-on-surface">
          Admin Console Access Restricted
        </h1>
        <p className="text-sm text-on-surface-muted max-w-md">
          Only named Platform Administrator accounts with MFA verification can review listings, inspect cross-tenant bookings, and write audit decisions.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth', redirectTo: 'admin' })}
          className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          Sign In as Admin
        </button>
      </div>
    );
  }

  if (currentUser.role !== 'admin') {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-4">
        <AlertCircle className="w-8 h-8 text-error" />
        <h1 className="font-display text-xl font-bold text-on-surface">
          Unauthorized · Platform Admin Role Required
        </h1>
        <p className="text-sm text-on-surface-muted max-w-md">
          Signed in as {currentUser.name} ({currentUser.role}). Cross-tenant review and audit logs are blocked for customer and provider roles.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth', redirectTo: 'admin' })}
          className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          Switch Account
        </button>
      </div>
    );
  }

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModal) return;
    setModalError(null);

    let res: { ok: boolean; error?: string } = { ok: false, error: 'Unsupported action' };

    if (decisionModal.kind === 'listing_review') {
      res = reviewListing(
        decisionModal.id,
        decisionModal.decisionValue as 'approved' | 'rejected' | 'changes_requested',
        reasonInput
      );
    } else if (decisionModal.kind === 'provider_review') {
      res = reviewProviderApplication(
        decisionModal.id,
        decisionModal.decisionValue as 'approved' | 'rejected',
        reasonInput
      );
    } else if (decisionModal.kind === 'listing_suspend') {
      res = toggleListingSuspension(
        decisionModal.id,
        decisionModal.decisionValue === 'suspend',
        reasonInput
      );
    } else if (decisionModal.kind === 'user_suspend') {
      res = toggleUserSuspension(
        decisionModal.id,
        decisionModal.decisionValue === 'suspend',
        reasonInput
      );
    } else if (decisionModal.kind === 'support_resolve') {
      res = resolveSupportCase(decisionModal.id, reasonInput);
    } else if (decisionModal.kind === 'reconcile') {
      res = reconcileBookingPayment(
        decisionModal.id,
        decisionModal.decisionValue as 'confirm' | 'refund',
        reasonInput
      );
    }

    if (!res.ok) {
      setModalError(res.error || 'Action failed.');
      return;
    }

    setNotice(`Recorded ${decisionModal.actionLabel} and appended immutable AuditEvent.`);
    setDecisionModal(null);
    setReasonInput('');
  };

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
      {/* Header & Global Lookup */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-success mb-1">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>MFA Verified · {currentUser.name}</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Listing Review &amp; Operations
          </h1>
          <p className="text-sm text-on-surface-muted mt-0.5">
            Verify provider submissions before publication. All sensitive decisions append an immutable audit event.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Search booking ref, payment ID, listing..."
              className="w-72 rounded-lg border border-outline-variant bg-surface-card pl-9 pr-3.5 py-2 text-sm text-on-surface outline-none focus:border-primary"
            />
          </div>
        </div>
      </div>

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

      {/* Pending Review Queue (Listings + Provider Applications) */}
      <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            Pending review queue ({pendingListings.length + pendingProviders.length})
          </h2>
        </div>

        {pendingListings.length === 0 && pendingProviders.length === 0 ? (
          <p className="text-sm text-on-surface-muted">
            All submitted listings and provider applications have been reviewed.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingListings.map((l) => (
              <article
                key={l.id}
                className="rounded-xl bg-surface-muted p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-warning">Pending Listing Review</span>
                    <span className="font-mono text-on-surface-muted">{l.refCode}</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-on-surface mt-1">
                    {l.name}
                  </h3>
                  <p className="text-sm text-on-surface-muted">
                    Provider: {l.providerName} · {l.totalCapacity} spaces ·{' '}
                    {formatInr(l.pricePerHourInr)}/hr ·{' '}
                    {l.supportedVehicles.map((v) => VEHICLE_LABELS[v]).join(', ')}
                  </p>
                  <p className="text-xs text-on-surface-muted mt-1">{l.address}</p>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={() =>
                      setDecisionModal({
                        kind: 'listing_review',
                        id: l.id,
                        title: `Approve ${l.refCode} (${l.name})`,
                        actionLabel: 'listing approval',
                        decisionValue: 'approved',
                      })
                    }
                    className="flex-1 px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-xs font-semibold cursor-pointer"
                  >
                    Approve Listing
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDecisionModal({
                        kind: 'listing_review',
                        id: l.id,
                        title: `Reject ${l.refCode} (${l.name})`,
                        actionLabel: 'listing rejection',
                        decisionValue: 'rejected',
                      })
                    }
                    className="px-4 py-2 rounded-lg bg-error-bg text-error-fg hover:opacity-90 text-xs font-semibold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </article>
            ))}

            {pendingProviders.map((p) => (
              <article
                key={p.id}
                className="rounded-xl bg-surface-muted p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-warning">Pending Provider Onboarding</span>
                    <span className="font-mono text-on-surface-muted capitalize">
                      {p.facilityType}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-on-surface mt-1">
                    {p.businessName}
                  </h3>
                  <p className="text-sm text-on-surface-muted">
                    Owner: {p.ownerName} · {p.contactEmail} · {p.contactPhone}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={() =>
                      setDecisionModal({
                        kind: 'provider_review',
                        id: p.id,
                        title: `Approve Provider ${p.businessName}`,
                        actionLabel: 'provider approval',
                        decisionValue: 'approved',
                      })
                    }
                    className="flex-1 px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-xs font-semibold cursor-pointer"
                  >
                    Approve Provider
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDecisionModal({
                        kind: 'provider_review',
                        id: p.id,
                        title: `Reject Provider ${p.businessName}`,
                        actionLabel: 'provider rejection',
                        decisionValue: 'rejected',
                      })
                    }
                    className="px-4 py-2 rounded-lg bg-error-bg text-error-fg hover:opacity-90 text-xs font-semibold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Payment Reconciliation Exceptions & Support Cases */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            Payment &amp; booking exceptions ({exceptionBookings.length})
          </h2>
          {exceptionBookings.length === 0 ? (
            <p className="text-sm text-on-surface-muted">
              No pending or reconciliation-required bookings.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {exceptionBookings.map((b) => (
                <div key={b.id} className="p-4 rounded-xl bg-surface-muted flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-semibold text-error">
                      {b.reference} · {b.status.replace('_', ' ')}
                    </span>
                    <span className="text-on-surface-muted">{b.paymentReference}</span>
                  </div>
                  <p className="text-sm text-on-surface">
                    {b.listingName} · {b.customerName} ·{' '}
                    <span className="font-mono font-semibold">{formatInrExact(b.totalAmount)}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDecisionModal({
                          kind: 'reconcile',
                          id: b.id,
                          title: `Confirm Booking ${b.reference}`,
                          actionLabel: 'reconcile confirm',
                          decisionValue: 'confirm',
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                    >
                      Confirm Reservation
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDecisionModal({
                          kind: 'reconcile',
                          id: b.id,
                          title: `Refund Payment ${b.paymentReference}`,
                          actionLabel: 'reconcile refund',
                          decisionValue: 'refund',
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg border border-outline-variant bg-surface-card text-on-surface text-xs font-semibold cursor-pointer"
                    >
                      Issue Refund
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            Open support cases ({openSupportCases.length})
          </h2>
          {openSupportCases.length === 0 ? (
            <p className="text-sm text-on-surface-muted">No open support cases.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {openSupportCases.map((sc) => (
                <div key={sc.id} className="p-4 rounded-xl bg-surface-muted flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-primary">{sc.trackingRef}</span>
                    <span className="text-on-surface-muted capitalize">
                      {sc.category.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-sm text-on-surface">{sc.message}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-on-surface-muted">
                      Reporter: {sc.reporterName}
                      {sc.bookingReference ? ` · ${sc.bookingReference}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDecisionModal({
                          kind: 'support_resolve',
                          id: sc.id,
                          title: `Resolve Case ${sc.trackingRef}`,
                          actionLabel: 'support resolution',
                          decisionValue: 'resolved',
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                    >
                      Resolve Case
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Lookup Results: Listings & Bookings Moderation */}
      <section className="bg-surface-card border border-outline-variant rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            Directory &amp; booking lookup
          </h2>
          <span className="text-xs text-on-surface-muted tabular-nums">
            {lookupResults.listings.length} listings · {lookupResults.bookings.length} bookings
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-muted border-b border-outline-variant text-xs font-medium text-on-surface-muted">
                <th className="px-6 py-3">Reference / Listing</th>
                <th className="px-6 py-3">Provider</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-sm">
              {lookupResults.listings.map((l) => (
                <tr key={l.id}>
                  <td className="px-6 py-3.5">
                    <span className="font-semibold text-on-surface block">{l.name}</span>
                    <span className="font-mono text-xs text-on-surface-muted">{l.refCode}</span>
                  </td>
                  <td className="px-6 py-3.5 text-on-surface-muted">{l.providerName}</td>
                  <td className="px-6 py-3.5">
                    {l.approvalStatus === 'approved' && l.isActive ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Active</span>
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-error capitalize">
                        {l.approvalStatus.replace('_', ' ')}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    {l.approvalStatus === 'suspended' ? (
                      <button
                        type="button"
                        onClick={() =>
                          setDecisionModal({
                            kind: 'listing_suspend',
                            id: l.id,
                            title: `Reactivate ${l.refCode}`,
                            actionLabel: 'listing reactivation',
                            decisionValue: 'reactivate',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold text-primary hover:bg-surface-muted cursor-pointer"
                      >
                        Reactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setDecisionModal({
                            kind: 'listing_suspend',
                            id: l.id,
                            title: `Suspend ${l.refCode} (${l.name})`,
                            actionLabel: 'listing suspension',
                            decisionValue: 'suspend',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-error-bg text-error-fg text-xs font-semibold cursor-pointer"
                      >
                        Suspend
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {lookupResults.users.map((u) => (
                <tr key={u.id}>
                  <td className="px-6 py-3.5">
                    <span className="font-semibold text-on-surface block">{u.name}</span>
                    <span className="text-xs text-on-surface-muted">{u.email}</span>
                  </td>
                  <td className="px-6 py-3.5 capitalize text-on-surface-muted">{u.role}</td>
                  <td className="px-6 py-3.5 capitalize text-xs font-semibold">{u.status}</td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setDecisionModal({
                          kind: 'user_suspend',
                          id: u.id,
                          title: `${u.status === 'suspended' ? 'Reactivate' : 'Suspend'} ${u.email}`,
                          actionLabel: u.status === 'suspended' ? 'user reactivation' : 'user suspension',
                          decisionValue: u.status === 'suspended' ? 'reactivate' : 'suspend',
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold cursor-pointer"
                    >
                      {u.status === 'suspended' ? 'Reactivate User' : 'Suspend User'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Append-Only Audit Log */}
      <section className="bg-surface-card border border-outline-variant rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            Recent audit events
          </h2>
          <span className="text-xs text-on-surface-muted tabular-nums">
            {auditEvents.length} recorded
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-muted border-b border-outline-variant text-xs font-medium text-on-surface-muted">
                <th className="px-6 py-3">Timestamp</th>
                <th className="px-6 py-3">Actor</th>
                <th className="px-6 py-3">Action</th>
                <th className="px-6 py-3">Target</th>
                <th className="px-6 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-sm">
              {auditEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-6 py-3 font-mono text-xs text-on-surface-muted tabular-nums whitespace-nowrap">
                    {new Date(ev.timestamp).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-6 py-3 text-on-surface whitespace-nowrap">{ev.actorName}</td>
                  <td className="px-6 py-3 font-mono text-xs text-primary whitespace-nowrap">
                    {ev.action}
                  </td>
                  <td className="px-6 py-3 font-mono text-xs text-on-surface">{ev.target}</td>
                  <td className="px-6 py-3 text-xs text-on-surface-muted">{ev.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mandatory Reason Audit Modal */}
      {decisionModal && (
        <div className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4">
          <div className="bg-surface-card border border-outline-variant rounded-2xl max-w-md w-full p-6 shadow-lg flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-on-surface">
                {decisionModal.title}
              </h2>
              <button
                type="button"
                onClick={() => setDecisionModal(null)}
                className="p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">
                  Recorded audit reason (required)
                </span>
                <textarea
                  rows={3}
                  required
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="State verification evidence, policy basis, or resolution summary..."
                  className="rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface outline-none focus:border-primary"
                />
              </label>

              {modalError && <p className="text-xs font-medium text-error">{modalError}</p>}

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setDecisionModal(null)}
                  className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                >
                  Confirm &amp; Record Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
