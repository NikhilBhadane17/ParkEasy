import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { useParkEase } from '../context/ParkEaseContext';
import { PaymentMethod, SimulatedGatewayMode } from '../types/parkease';
import { formatInrExact, formatTimeWindow, VEHICLE_LABELS } from '../utils/availability';
import { FacilityImage } from './FacilityImage';

interface CheckoutViewProps {
  bookingId?: string;
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({ bookingId }) => {
  const {
    bookings,
    vehicles,
    currentUser,
    activeCheckoutBookingId,
    processCheckoutPayment,
    navigate,
  } = useParkEase();

  const targetId = bookingId || activeCheckoutBookingId;
  const booking = bookings.find((b) => b.id === targetId);

  const customerVehicles = vehicles.filter((v) => v.customerId === currentUser?.id);

  const [vehicleReg, setVehicleReg] = useState(booking?.vehicleReg || 'KA 03 MG 4821');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(booking?.paymentMethod || 'upi');
  const [acceptedPolicy, setAcceptedPolicy] = useState(true);
  const [gatewayMode, setGatewayMode] = useState<SimulatedGatewayMode>('verified_success');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(585);

  useEffect(() => {
    if (!booking?.holdExpiresAt) return;
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(booking.holdExpiresAt!).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [booking?.holdExpiresAt]);

  if (!currentUser || !booking || booking.customerId !== currentUser.id) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-12 text-center flex flex-col items-center gap-4">
        <AlertCircle className="w-8 h-8 text-warning" />
        <h1 className="font-display text-xl font-semibold text-on-surface">
          No active reservation hold
        </h1>
        <p className="text-sm text-on-surface-muted">
          Select a parking facility and time window first to initiate a 10-minute checkout hold.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'search' })}
          className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold cursor-pointer"
        >
          Search Parking
        </button>
      </div>
    );
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;
    setErrorMsg(null);
    setProcessing(true);

    const res = await processCheckoutPayment({
      bookingId: booking.id,
      vehicleReg,
      paymentMethod,
      acceptedPolicy,
      gatewayMode,
    });
    setProcessing(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Payment could not be verified.');
    }
  };

  // Terminal or post-payment states
  if (booking.status === 'confirmed') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-success-bg text-success-fg flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <span className="font-mono text-xs font-semibold text-success-fg">
                Booking Confirmed · {booking.reference}
              </span>
              <h1 className="font-display text-2xl font-bold text-on-surface mt-1">
                {booking.listingName}
              </h1>
              <p className="text-sm text-on-surface-muted mt-0.5">
                {formatTimeWindow(booking.startIso, booking.endIso)} · {booking.vehicleReg}
              </p>
            </div>
          </div>

          <div className="bg-surface-muted rounded-xl p-4 flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-on-surface-muted">Arrival instructions</span>
            <p className="text-sm text-on-surface leading-relaxed">{booking.accessInstructions}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-outline-variant text-sm">
            <div>
              <span className="text-xs text-on-surface-muted block">Amount paid</span>
              <span className="font-mono font-semibold text-on-surface tabular-nums">
                {formatInrExact(booking.totalAmount)}
              </span>
            </div>
            <div>
              <span className="text-xs text-on-surface-muted block">Gateway reference</span>
              <span className="font-mono font-medium text-on-surface tabular-nums">
                {booking.paymentReference}
              </span>
            </div>
            <div>
              <span className="text-xs text-on-surface-muted block">Cancellation policy</span>
              <span className="text-on-surface">{booking.cancellationPolicyText}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate({ page: 'bookings' })}
              className="px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-primary-hover text-sm font-semibold cursor-pointer"
            >
              View in My Bookings
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'search' })}
              className="px-5 py-2.5 rounded-lg border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-muted text-sm font-semibold cursor-pointer"
            >
              Back to Search
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
      {/* Contextual Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-outline-variant">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate({ page: 'listing', listingId: booking.listingId })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface hover:text-primary cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Listing</span>
          </button>
          <span className="text-outline-variant" aria-hidden="true">|</span>
          <span className="font-display text-base font-semibold text-on-surface">Confirm &amp; Pay</span>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-warning-bg text-warning-fg text-xs font-semibold tabular-nums">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Space held for {mm}:{ss}</span>
        </div>
      </div>

      {/* Pending / Reconciliation Notice Banners (PRD FR-PAY-03) */}
      {booking.status === 'payment_pending' && (
        <div className="rounded-xl bg-warning-bg text-warning-fg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm">
            <RefreshCw className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Payment verification pending ({booking.paymentReference})
              </p>
              <p className="text-xs mt-0.5">
                Per security policy, client redirects never confirm a booking until the server verifies the payment gateway webhook. You may check status in My Bookings or retry verification below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'bookings' })}
            className="px-3.5 py-2 rounded-lg bg-surface-card text-on-surface text-xs font-semibold border border-outline-variant whitespace-nowrap cursor-pointer"
          >
            Check Booking Status
          </button>
        </div>
      )}

      {booking.status === 'reconciliation_required' && (
        <div className="rounded-xl bg-error-bg text-error-fg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Reconciliation Required · Ref {booking.reference} ({booking.paymentReference})
              </p>
              <p className="text-xs mt-0.5">
                Payment succeeded at the gateway, but capacity confirmation failed. You will not be charged twice—operations can confirm or refund this booking in the Admin Console.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'bookings' })}
            className="px-3.5 py-2 rounded-lg bg-surface-card text-on-surface text-xs font-semibold border border-outline-variant whitespace-nowrap cursor-pointer"
          >
            View in My Bookings
          </button>
        </div>
      )}

      <form onSubmit={handlePaySubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
            <h1 className="font-display text-lg font-semibold text-on-surface">1. Vehicle details</h1>

            {customerVehicles.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-on-surface-muted">Saved vehicles:</span>
                {customerVehicles.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVehicleReg(v.registrationNumber)}
                    className={`px-3 py-1.5 rounded-md border text-xs font-mono font-medium transition-colors cursor-pointer ${
                      vehicleReg.toUpperCase() === v.registrationNumber
                        ? 'border-primary bg-primary-tint text-primary'
                        : 'border-outline-variant bg-surface-card text-on-surface hover:bg-surface-muted'
                    }`}
                  >
                    {v.registrationNumber} ({v.nickname})
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Registration number</span>
                <input
                  type="text"
                  value={vehicleReg}
                  onChange={(e) => setVehicleReg(e.target.value.toUpperCase())}
                  placeholder="KA 03 MG 4821"
                  required
                  className="w-full rounded-lg border border-outline-variant bg-surface-card px-3.5 py-2.5 font-mono text-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-muted">Vehicle category</span>
                <input
                  type="text"
                  value={VEHICLE_LABELS[booking.vehicleType]}
                  readOnly
                  className="w-full rounded-lg border border-outline-variant bg-surface-muted px-3.5 py-2.5 text-sm text-on-surface"
                />
              </label>
            </div>
            <p className="text-xs text-on-surface-muted">
              Your registration number is shared only with the confirmed parking provider for gate entry verification.
            </p>
          </section>

          <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4">
            <h2 className="font-display text-lg font-semibold text-on-surface">2. Payment method</h2>

            <div className="flex flex-col gap-3">
              <label
                className={`flex items-center justify-between p-4 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'upi'
                    ? 'border-primary bg-primary-tint/50'
                    : 'border-outline-variant bg-surface-card hover:bg-surface-muted'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="pay_method"
                    checked={paymentMethod === 'upi'}
                    onChange={() => setPaymentMethod('upi')}
                    className="text-primary focus:ring-primary"
                  />
                  <div>
                    <span className="font-display text-sm font-semibold text-on-surface block">
                      UPI (GPay, PhonePe, BHIM)
                    </span>
                    <span className="text-xs text-on-surface-muted">
                      Server-verified webhook confirmation via payment gateway
                    </span>
                  </div>
                </div>
                <QrCode className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              </label>

              <label
                className={`flex items-center justify-between p-4 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'card'
                    ? 'border-primary bg-primary-tint/50'
                    : 'border-outline-variant bg-surface-card hover:bg-surface-muted'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="pay_method"
                    checked={paymentMethod === 'card'}
                    onChange={() => setPaymentMethod('card')}
                    className="text-primary focus:ring-primary"
                  />
                  <div>
                    <span className="font-display text-sm font-semibold text-on-surface block">
                      Credit or Debit Card
                    </span>
                    <span className="text-xs text-on-surface-muted">Visa, Mastercard, RuPay</span>
                  </div>
                </div>
                <CreditCard className="w-5 h-5 text-on-surface-muted shrink-0" aria-hidden="true" />
              </label>
            </div>

            {/* Sandbox Gateway Outcome Selector for PRD Flow 2 & 3 verification */}
            <div className="pt-3 border-t border-outline-variant flex flex-col gap-2">
              <span className="text-xs font-medium text-on-surface-muted">
                Payment gateway verification mode (sandbox test)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'verified_success', label: 'Verified Paid' },
                    { id: 'gateway_pending', label: 'Webhook Pending' },
                    { id: 'gateway_failed', label: 'Declined / Retry' },
                    { id: 'paid_conflict', label: 'Paid Conflict' },
                  ] as { id: SimulatedGatewayMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setGatewayMode(mode.id)}
                    className={`px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      gatewayMode === mode.id
                        ? 'border-primary bg-primary-tint text-primary font-semibold'
                        : 'border-outline-variant bg-surface-card text-on-surface-muted hover:bg-surface-muted'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedPolicy}
                onChange={(e) => setAcceptedPolicy(e.target.checked)}
                className="mt-0.5 rounded border-outline-variant text-primary focus:ring-primary"
              />
              <span className="text-sm text-on-surface-muted leading-relaxed">
                I accept the cancellation policy: {booking.cancellationPolicyText}
              </span>
            </label>
          </section>
        </div>

        {/* Right Column: Summary & Pay CTA (5 cols) */}
        <aside className="lg:col-span-5">
          <div className="bg-surface-card border border-outline-variant rounded-2xl p-6 shadow-sm flex flex-col gap-5">
            <div className="flex items-start gap-3.5 pb-4 border-b border-outline-variant">
              <div className="w-20 h-16 rounded-lg overflow-hidden bg-surface-muted shrink-0">
                <FacilityImage
                  src={booking.listingImageUrl}
                  alt={booking.listingName}
                  title={booking.listingName}
                />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-on-surface">
                  {booking.listingName}
                </h2>
                <p className="text-xs text-on-surface-muted mt-0.5">{booking.listingArea}</p>
                <p className="text-xs font-medium text-on-surface tabular-nums mt-1.5">
                  {formatTimeWindow(booking.startIso, booking.endIso)}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 text-sm">
              <div className="flex items-center justify-between text-on-surface-muted">
                <span>
                  Base parking ({booking.durationHours} hrs × ₹{booking.hourlyRate})
                </span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {formatInrExact(booking.baseAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-on-surface-muted">
                <span>Platform fee</span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {formatInrExact(booking.platformFee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-on-surface-muted">
                <span>GST (18% on fee)</span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {formatInrExact(booking.gstAmount)}
                </span>
              </div>
              <div className="pt-3 border-t border-outline-variant flex items-center justify-between">
                <span className="font-display font-semibold text-on-surface">Total due</span>
                <span className="font-mono text-lg font-bold text-primary tabular-nums">
                  {formatInrExact(booking.totalAmount)}
                </span>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg bg-error-bg text-error-fg px-3.5 py-2.5 text-sm font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="submit"
                disabled={processing || booking.status === 'reconciliation_required'}
                className="w-full inline-flex items-center justify-center gap-2 bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span className="tabular-nums">
                  {processing
                    ? 'Verifying payment...'
                    : `Pay ${formatInrExact(booking.totalAmount)} & Confirm`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate({ page: 'listing', listingId: booking.listingId })}
                className="w-full inline-flex items-center justify-center border border-outline-variant bg-surface-card text-on-surface hover:bg-surface-muted px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
              >
                Cancel &amp; Return
              </button>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
};
