import { CheckCircle2, Printer, Ticket, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AppRoute } from '../components/Navbar';
import { api } from '../lib/api';
import { formatCurrency, formatDateShort, formatDateTime } from '../lib/format';
import type { Booking } from '../types';

interface ConfirmationPageProps {
  bookingId: string;
  navigate: (route: AppRoute) => void;
}

export function ConfirmationPage({ bookingId, navigate }: ConfirmationPageProps) {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getBooking(bookingId)
      .then((res) => setBooking(res.booking))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load booking receipt.'))
      .finally(() => setLoading(false));
  }, [bookingId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="h-96 rounded-2xl bg-[#111622] animate-pulse" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h2 className="text-2xl font-bold text-white">{error || 'Booking not found'}</h2>
        <button
          type="button"
          onClick={() => navigate({ page: 'bookings' })}
          className="rounded-lg bg-[#E11D48] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go to My Bookings
        </button>
      </div>
    );
  }

  const isCancelled = booking.bookingStatus === 'Cancelled';

  return (
    <div className="min-h-screen bg-[#080B12] py-12 px-4 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Confirmation Banner */}
        <div className="text-center space-y-2 no-print">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              isCancelled ? 'bg-rose-500/15 text-rose-400' : 'bg-emerald-500/15 text-emerald-400'
            }`}
          >
            {isCancelled ? <XCircle className="h-8 w-8" /> : <CheckCircle2 className="h-8 w-8" />}
          </div>
          <h1 className="font-display text-3xl font-bold text-white">
            {isCancelled ? 'Booking Cancelled' : 'Booking Confirmed'}
          </h1>
          <p className="text-sm text-slate-400">
            {isCancelled
              ? 'Your reserved seats have been released and your simulated payment has been marked refunded.'
              : 'Your e-ticket receipt is ready. Present your Booking ID at the cinema entrance.'}
          </p>
        </div>

        {/* Printable Ticket Receipt */}
        <article className="print-receipt rounded-2xl border border-white/10 bg-[#111622] overflow-hidden shadow-2xl">
          <div className="bg-gradient-to-r from-[#1E1018] via-[#151828] to-[#111622] px-6 py-5 border-b border-white/[0.08] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#E11D48] text-white">
                <Ticket className="h-4 w-4" />
              </span>
              <div>
                <p className="font-display text-lg font-bold text-white">CineBook E-Ticket</p>
                <p className="text-xs text-slate-400">Booking ID: <span className="font-mono text-white">{booking.bookingId}</span></p>
              </div>
            </div>
            <div className="text-right">
              <p className={`text-sm font-semibold ${isCancelled ? 'text-rose-400' : 'text-emerald-400'}`}>
                {booking.bookingStatus}
              </p>
              <p className="text-xs text-slate-400">{booking.paymentStatus}</p>
            </div>
          </div>

          <div className="p-6 space-y-6">
            <div>
              <p className="text-xs text-slate-400">Movie</p>
              <h2 className="font-display text-2xl font-bold text-white mt-0.5">{booking.movieTitle}</h2>
              <p className="text-sm text-slate-300 mt-1">
                {booking.cinemaName} · Screen {booking.screenNumber}
              </p>
              <p className="text-xs text-slate-400">{booking.cinemaLocation}</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-white/[0.08] text-sm tabular-nums">
              <div>
                <span className="block text-xs text-slate-400">Date</span>
                <span className="font-medium text-white">{formatDateShort(booking.showDate)}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Show Time</span>
                <span className="font-medium text-white">{booking.showTime}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Tickets</span>
                <span className="font-medium text-white">{booking.selectedSeats.length}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Seats</span>
                <span className="font-mono font-semibold text-amber-300">{booking.selectedSeats.join(', ')}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="block text-xs text-slate-400">Customer Name</span>
                <span className="font-medium text-white">{booking.customerName}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Email</span>
                <span className="font-medium text-white truncate block">{booking.customerEmail}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Payment Method</span>
                <span className="font-medium text-white">{booking.paymentMethod}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Transaction Reference</span>
                <span className="font-mono text-xs text-slate-200">{booking.transactionRef}</span>
              </div>
            </div>

            <div className="space-y-2 pt-4 border-t border-white/[0.08] text-sm tabular-nums">
              {booking.seatDetails.map((d) => (
                <div key={d.seatNumber} className="flex justify-between text-slate-300">
                  <span>
                    Seat {d.seatNumber} ({d.category})
                  </span>
                  <span className="font-mono">{formatCurrency(d.price)}</span>
                </div>
              ))}
              <div className="flex justify-between text-slate-400">
                <span>Convenience Fee</span>
                <span className="font-mono">{formatCurrency(booking.convenienceFee)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-white pt-2 border-t border-white/[0.08]">
                <span>Total Amount</span>
                <span className="font-mono text-rose-400">{formatCurrency(booking.totalAmount)}</span>
              </div>
            </div>

            <div className="text-xs text-slate-400 tabular-nums space-y-1">
              <p>Booked on {formatDateTime(booking.bookingDate)}</p>
              {booking.cancelledAt && (
                <p className="text-rose-300">
                  Cancelled on {formatDateTime(booking.cancelledAt)} — {booking.cancellationReason}
                </p>
              )}
            </div>
          </div>
        </article>

        <div className="flex flex-wrap items-center justify-center gap-3 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111622] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1A2233] transition-colors"
          >
            <Printer className="h-4 w-4" />
            Print Receipt
          </button>
          <button
            type="button"
            onClick={() => navigate({ page: 'bookings' })}
            className="rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-5 py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48]"
          >
            View My Bookings
          </button>
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="rounded-lg border border-white/10 px-5 py-2.5 text-sm font-medium text-slate-300 hover:text-white"
          >
            Browse Movies
          </button>
        </div>
      </div>
    </div>
  );
}
