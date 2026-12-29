import { Calendar, MapPin, Receipt, Ticket, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatCurrency, formatDateShort, formatDateTime } from '../lib/format';
import type { Booking } from '../types';

export function BookingsPage({ navigate }: { navigate: (route: AppRoute) => void }) {
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'Confirmed' | 'Cancelled'>('all');
  const [cancellingTarget, setCancellingTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('Change of plans');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const loadBookings = async () => {
    setLoading(true);
    try {
      const res = await api.getMyBookings();
      setBookings(res.bookings);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load bookings.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ page: 'auth', mode: 'login', redirectAfter: { page: 'bookings' } });
      return;
    }
    void loadBookings();
  }, [isAuthenticated]);

  const handleConfirmCancel = async () => {
    if (!cancellingTarget) return;
    setSubmittingCancel(true);
    try {
      const res = await api.cancelBooking(cancellingTarget.bookingId, cancelReason);
      setBookings((prev) =>
        prev.map((b) => (b.bookingId === res.booking.bookingId ? res.booking : b))
      );
      showToast(`Booking ${res.booking.bookingId} cancelled. Seats released.`, 'success');
      setCancellingTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel booking.', 'error');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const visibleBookings = bookings.filter((b) => filter === 'all' || b.bookingStatus === filter);

  return (
    <div className="min-h-screen bg-[#080B12] py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">My Bookings</h1>
            <p className="mt-1 text-sm text-slate-400">
              View ticket receipts, upcoming screenings, and cancellation status
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-[#111622] p-1 border border-white/[0.06] self-start">
            {(['all', 'Confirmed', 'Cancelled'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab ? 'bg-[#E11D48] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab === 'all' ? 'All' : tab}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-36 rounded-xl bg-[#111622] animate-pulse" />
            ))}
          </div>
        ) : visibleBookings.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#111622] p-12 text-center space-y-4">
            <Ticket className="mx-auto h-10 w-10 text-slate-500" />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-white">No bookings found</h2>
              <p className="text-sm text-slate-400">
                {filter === 'all'
                  ? 'You have not booked any movie tickets yet.'
                  : `No ${filter.toLowerCase()} bookings in your history.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'home' })}
              className="rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Browse Movies
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleBookings.map((booking) => {
              const isCancelled = booking.bookingStatus === 'Cancelled';
              return (
                <article
                  key={booking.bookingId}
                  className="rounded-xl border border-white/[0.08] bg-[#111622] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
                >
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                      <span className="font-mono text-slate-300">{booking.bookingId}</span>
                      <span className="text-slate-600">·</span>
                      <span className={`font-semibold ${isCancelled ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {booking.bookingStatus}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{booking.paymentStatus}</span>
                    </div>

                    <h2 className="font-display text-xl font-bold text-white truncate">
                      {booking.movieTitle}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-300 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-rose-400 shrink-0" />
                        {booking.cinemaName} (Scr {booking.screenNumber})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
                        {formatDateShort(booking.showDate)} · {booking.showTime}
                      </span>
                    </div>

                    <p className="text-sm text-slate-400 tabular-nums">
                      Seats:{' '}
                      <span className="font-mono font-semibold text-amber-300">
                        {booking.selectedSeats.join(', ')}
                      </span>
                      <span className="mx-2 text-slate-600">·</span>
                      {booking.selectedSeats.length} {booking.selectedSeats.length === 1 ? 'ticket' : 'tickets'}
                    </p>

                    {isCancelled && booking.cancelledAt && (
                      <p className="text-xs text-rose-300 tabular-nums">
                        Cancelled {formatDateTime(booking.cancelledAt)} · {booking.cancellationReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end justify-between gap-3 shrink-0 border-t md:border-t-0 md:border-l border-white/[0.08] pt-4 md:pt-0 md:pl-6">
                    <div className="md:text-right">
                      <span className="block text-xs text-slate-400">Total Amount</span>
                      <span className="font-mono text-xl font-bold text-white tabular-nums">
                        {formatCurrency(booking.totalAmount)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'confirmation', bookingId: booking.bookingId })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Receipt
                      </button>
                      {booking.canCancel && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancellingTarget(booking);
                            setCancelReason('Change of plans');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Cancel Confirmation Modal */}
      {cancellingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-dialog-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111622] p-6 space-y-5 shadow-2xl">
            <div className="space-y-1.5">
              <h2 id="cancel-dialog-title" className="font-display text-xl font-bold text-white">
                Cancel Booking {cancellingTarget.bookingId}?
              </h2>
              <p className="text-sm text-slate-400">
                Seats <span className="font-mono text-amber-300">{cancellingTarget.selectedSeats.join(', ')}</span> for{' '}
                <strong className="text-white">{cancellingTarget.movieTitle}</strong> will be immediately released for other customers.
              </p>
            </div>

            <div>
              <label htmlFor="cancel-reason" className="block text-xs font-medium text-slate-300 mb-1.5">
                Reason for Cancellation
              </label>
              <select
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white focus:border-rose-500 focus:outline-none"
              >
                <option value="Change of plans">Change of plans</option>
                <option value="Booked wrong show timing">Booked wrong show timing</option>
                <option value="Booked wrong seats">Booked wrong seats</option>
                <option value="Personal emergency">Personal emergency</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCancellingTarget(null)}
                className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/5"
              >
                Keep Tickets
              </button>
              <button
                type="button"
                disabled={submittingCancel}
                onClick={handleConfirmCancel}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {submittingCancel ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
