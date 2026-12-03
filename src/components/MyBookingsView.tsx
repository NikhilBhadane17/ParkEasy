import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Flag,
  Lock,
  Plus,
  Star,
  User,
  X,
} from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { Booking, SupportCategory } from '../types/parkease';
import {
  evaluateCancellationEligibility,
  formatInrExact,
  formatTimeWindow,
} from '../utils/availability';
import { FacilityImage } from './FacilityImage';

type BookingTab = 'upcoming' | 'past' | 'cancelled';

export const MyBookingsView: React.FC = () => {
  const {
    currentUser,
    bookings,
    supportCases,
    cancelBooking,
    createSupportCase,
    addReview,
    navigate,
  } = useParkEase();

  const [activeTab, setActiveTab] = useState<BookingTab>('upcoming');
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [reportTarget, setReportTarget] = useState<Booking | null>(null);
  const [reportCategory, setReportCategory] = useState<SupportCategory>('access_issue');
  const [reportMsg, setReportMsg] = useState('');
  const [reportSuccessRef, setReportSuccessRef] = useState<string | null>(null);

  const [reviewTarget, setReviewTarget] = useState<Booking | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  const myBookings = useMemo(() => {
    if (!currentUser) return [];
    return bookings.filter((b) => b.customerId === currentUser.id);
  }, [bookings, currentUser]);

  const categorized = useMemo(() => {
    const upcoming = myBookings.filter((b) =>
      ['held', 'payment_pending', 'confirmed', 'in_progress', 'reconciliation_required'].includes(
        b.status
      )
    );
    const past = myBookings.filter((b) => b.status === 'completed');
    const cancelled = myBookings.filter((b) =>
      ['cancelled', 'payment_failed', 'expired'].includes(b.status)
    );
    return { upcoming, past, cancelled };
  }, [myBookings]);

  const mySupportCases = useMemo(() => {
    if (!currentUser) return [];
    return supportCases.filter((c) => c.reporterId === currentUser.id);
  }, [supportCases, currentUser]);

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-surface-muted flex items-center justify-center text-primary">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-on-surface">Sign in to view your bookings</h1>
        <p className="text-sm text-on-surface-muted max-w-md">
          Booking references, gate arrival instructions, and cancellation controls are scoped to your authenticated driver account.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth', redirectTo: 'bookings' })}
          className="px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (currentUser.role !== 'customer') {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-4">
        <AlertCircle className="w-8 h-8 text-warning" />
        <h1 className="font-display text-xl font-bold text-on-surface">
          Driver account required for My Bookings
        </h1>
        <p className="text-sm text-on-surface-muted">
          You are currently signed in as {currentUser.name} ({currentUser.role}). Switch to a Driver account to manage personal reservations.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth', redirectTo: 'bookings' })}
          className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          Switch Account
        </button>
      </div>
    );
  }

  const displayedList = categorized[activeTab];

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    const res = await cancelBooking(cancelTarget.id, cancelReason);
    setCancelling(false);
    if (res.ok) {
      setCancelTarget(null);
      setCancelReason('');
      setActiveTab('cancelled');
      setFeedbackNotice(`Booking ${cancelTarget.reference} cancelled.`);
    }
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    const res = createSupportCase({
      bookingReference: reportTarget.reference,
      listingId: reportTarget.listingId,
      category: reportCategory,
      message: reportMsg,
    });
    if (res.ok && res.data) {
      setReportSuccessRef(res.data.trackingRef);
      setReportMsg('');
    }
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    const res = addReview(reviewTarget.listingId, reviewTarget.id, reviewRating, reviewComment);
    if (res.ok) {
      setReviewTarget(null);
      setReviewComment('');
      setFeedbackNotice(`Review submitted for ${reviewTarget.listingName}.`);
    }
  };

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface">My Bookings</h1>
          <p className="text-sm text-on-surface-muted mt-0.5">
            View confirmation references, gate arrival instructions, and cancellation eligibility.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate({ page: 'profile' })}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-muted text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <User className="w-4 h-4" aria-hidden="true" />
            <span>Profile &amp; Vehicles</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ page: 'search' })}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Book New Space</span>
          </button>
        </div>
      </div>

      {feedbackNotice && (
        <div className="rounded-xl bg-success-bg text-success-fg px-4 py-3 text-sm font-medium flex items-center justify-between">
          <span>{feedbackNotice}</span>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented Status Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-muted w-fit" role="tablist">
        {(
          [
            { id: 'upcoming', label: `Upcoming (${categorized.upcoming.length})` },
            { id: 'past', label: `Past (${categorized.past.length})` },
            { id: 'cancelled', label: `Cancelled (${categorized.cancelled.length})` },
          ] as { id: BookingTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-surface-card text-primary shadow-sm'
                  : 'text-on-surface-muted hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Booking Cards */}
      {displayedList.length === 0 ? (
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-10 text-center flex flex-col items-center gap-3">
          <Clock className="w-8 h-8 text-on-surface-muted" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-on-surface">
            No {activeTab} reservations
          </h2>
          <p className="text-sm text-on-surface-muted max-w-md">
            {activeTab === 'upcoming'
              ? 'Reserve an admin-approved parking space in Bengaluru before you travel.'
              : `You have no ${activeTab} bookings on record.`}
          </p>
          {activeTab === 'upcoming' && (
            <button
              type="button"
              onClick={() => navigate({ page: 'search' })}
              className="mt-1 px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
            >
              Find Parking
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {displayedList.map((b) => {
            const cancelEval = evaluateCancellationEligibility(b);
            return (
              <article
                key={b.id}
                className="bg-surface-card border border-outline-variant rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col gap-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-28 h-20 rounded-xl overflow-hidden bg-surface-muted shrink-0 hidden sm:block">
                      <FacilityImage
                        src={b.listingImageUrl}
                        alt={b.listingName}
                        title={b.listingName}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        {b.status === 'confirmed' || b.status === 'in_progress' || b.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 text-success">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {b.status === 'in_progress'
                                ? 'Checked In'
                                : b.status === 'completed'
                                ? 'Completed'
                                : 'Confirmed'}
                            </span>
                          </span>
                        ) : b.status === 'cancelled' ? (
                          <span className="inline-flex items-center gap-1 text-on-surface-muted">
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Cancelled</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-warning">
                            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="capitalize">{b.status.replace('_', ' ')}</span>
                          </span>
                        )}
                        <span className="text-outline" aria-hidden="true">·</span>
                        <span className="font-mono text-on-surface-muted tabular-nums">
                          Ref: {b.reference}
                        </span>
                      </div>

                      <h2 className="font-display text-lg font-semibold text-on-surface">
                        {b.listingName}
                      </h2>
                      <p className="text-sm text-on-surface-muted tabular-nums">
                        {formatTimeWindow(b.startIso, b.endIso)} · Vehicle: {b.vehicleReg}
                      </p>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <span className="font-mono text-base font-bold text-on-surface tabular-nums block">
                      {formatInrExact(b.totalAmount)}
                    </span>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        b.paymentStatus === 'paid'
                          ? 'text-success'
                          : b.paymentStatus === 'refunded'
                          ? 'text-primary'
                          : 'text-warning'
                      }`}
                    >
                      {b.paymentStatus === 'paid'
                        ? `Paid via ${b.paymentMethod.toUpperCase()}`
                        : b.paymentStatus.replace('_', ' ')}
                    </span>
                  </div>
                </div>

                {/* Arrival instructions or cancellation summary */}
                {(b.status === 'confirmed' || b.status === 'in_progress') && (
                  <div className="bg-surface-muted rounded-xl p-4 flex flex-col gap-1">
                    <span className="text-xs font-semibold text-on-surface-muted">
                      Arrival instructions
                    </span>
                    <p className="text-sm text-on-surface">{b.accessInstructions}</p>
                  </div>
                )}

                {b.status === 'cancelled' && b.refundEligibility && (
                  <div className="bg-surface-muted rounded-xl p-4 text-sm text-on-surface-muted">
                    {b.refundEligibility}
                  </div>
                )}

                {/* Action Footer */}
                <div className="pt-3.5 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-on-surface-muted">
                    {b.status === 'confirmed'
                      ? cancelEval.summary
                      : b.status === 'completed'
                      ? `Completed ${b.completedAt ? new Date(b.completedAt).toLocaleDateString('en-IN') : ''}`
                      : `Payment ref: ${b.paymentReference}`}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {(b.status === 'held' || b.status === 'payment_pending' || b.status === 'payment_failed') && (
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'checkout', bookingId: b.id })}
                        className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-xs font-semibold cursor-pointer"
                      >
                        Resume Checkout
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setReportTarget(b);
                        setReportSuccessRef(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-muted text-xs font-semibold cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Report Issue</span>
                    </button>

                    {b.status === 'completed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setReviewTarget(b)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-muted text-xs font-semibold cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Leave Review</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate({ page: 'listing', listingId: b.listingId })}
                          className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-xs font-semibold cursor-pointer"
                        >
                          Book Again
                        </button>
                      </>
                    )}

                    {(b.status === 'confirmed' || b.status === 'held' || b.status === 'payment_pending') && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="px-3.5 py-2 rounded-lg bg-error-bg text-error-fg hover:opacity-90 text-xs font-semibold cursor-pointer"
                      >
                        Cancel Booking
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* User Support Cases History */}
      {mySupportCases.length > 0 && (
        <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-3">
          <h2 className="font-display text-base font-semibold text-on-surface">
            Your support reports
          </h2>
          <div className="divide-y divide-outline-variant">
            {mySupportCases.map((sc) => (
              <div key={sc.id} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-mono text-xs font-semibold text-primary">
                    {sc.trackingRef}
                  </span>
                  {sc.bookingReference && (
                    <span className="font-mono text-xs text-on-surface-muted ml-2">
                      ({sc.bookingReference})
                    </span>
                  )}
                  <p className="text-on-surface mt-0.5">{sc.message}</p>
                  {sc.resolutionNotes && (
                    <p className="text-xs text-success-fg mt-1">Resolution: {sc.resolutionNotes}</p>
                  )}
                </div>
                <span className="text-xs font-semibold capitalize text-on-surface-muted shrink-0">
                  {sc.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cancel Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4">
          <div className="bg-surface-card border border-outline-variant rounded-2xl max-w-md w-full p-6 shadow-lg flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Cancel booking {cancelTarget.reference}?
              </h2>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-surface-muted rounded-xl p-3.5 text-sm text-on-surface">
              {evaluateCancellationEligibility(cancelTarget).summary}
            </div>

            <form onSubmit={handleConfirmCancel} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">
                  Reason for cancellation (optional)
                </span>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Schedule changed"
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface outline-none focus:border-primary"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-muted cursor-pointer"
                >
                  Keep Booking
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="px-4 py-2 rounded-lg bg-error text-on-primary text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Issue Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4">
          <div className="bg-surface-card border border-outline-variant rounded-2xl max-w-md w-full p-6 shadow-lg flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Report issue · {reportTarget.reference}
              </h2>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {reportSuccessRef ? (
              <div className="flex flex-col gap-4">
                <div className="rounded-xl bg-success-bg text-success-fg p-4 text-sm">
                  Support case created. Tracking reference:{' '}
                  <strong className="font-mono">{reportSuccessRef}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="w-full py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitReport} className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-on-surface-muted">Category</span>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value as SupportCategory)}
                    className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface outline-none focus:border-primary"
                  >
                    <option value="space_unavailable">Reserved space unavailable on arrival</option>
                    <option value="access_issue">Gate / attendant access issue</option>
                    <option value="payment_dispute">Payment or refund question</option>
                    <option value="listing_inaccuracy">Inaccurate facility details</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-on-surface-muted">Details</span>
                  <textarea
                    rows={3}
                    required
                    value={reportMsg}
                    onChange={(e) => setReportMsg(e.target.value)}
                    placeholder="Describe what happened at the facility or during payment..."
                    className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface outline-none focus:border-primary"
                  />
                </label>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setReportTarget(null)}
                    className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold text-on-surface cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4">
          <div className="bg-surface-card border border-outline-variant rounded-2xl max-w-md w-full p-6 shadow-lg flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Review {reviewTarget.listingName}
              </h2>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Rating</span>
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                >
                  <option value={5}>5 — Smooth arrival &amp; accurate listing</option>
                  <option value={4}>4 — Good overall experience</option>
                  <option value={3}>3 — Acceptable with minor friction</option>
                  <option value={2}>2 — Confusing entry or signage</option>
                  <option value={1}>1 — Poor experience</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Comment</span>
                <textarea
                  rows={3}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share gate entry tips or space fit feedback for other drivers..."
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3 py-2 text-sm text-on-surface"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                >
                  Publish Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
