import { ArrowLeft, CheckCircle2, CreditCard, Lock, ShieldCheck, Smartphone, Landmark } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, api } from '../lib/api';
import { formatCurrency, formatDateShort } from '../lib/format';
import type { Cinema, Movie, Seat, SeatCategory, Show } from '../types';

interface SeatSelectionPageProps {
  showId: string;
  navigate: (route: AppRoute) => void;
}

const MAX_SEATS = 10;

export function SeatSelectionPage({ showId, navigate }: SeatSelectionPageProps) {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const [show, setShow] = useState<Show | null>(null);
  const [movie, setMovie] = useState<Movie | null>(null);
  const [cinema, setCinema] = useState<Cinema | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [feePerTicket, setFeePerTicket] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [step, setStep] = useState<'select' | 'payment'>('select');
  const [paymentMethod, setPaymentMethod] = useState('UPI (Simulated)');
  const [processing, setProcessing] = useState(false);

  const selectedRef = useRef<string[]>([]);
  selectedRef.current = selectedIds;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getShowDetails(showId)
      .then((res) => {
        if (!active) return;
        setShow(res.show);
        setMovie(res.movie);
        setCinema(res.cinema);
        setSeats(res.seats);
        setFeePerTicket(res.convenienceFeePerTicket);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load seating chart.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Subscribe to real-time seat updates via SSE
    const source = new EventSource(`/api/shows/${encodeURIComponent(showId)}/stream`);
    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as { type: string; seats: Seat[] };
        if (data.type === 'seats' && Array.isArray(data.seats)) {
          setSeats(data.seats);
          // Remove any selected seat that became booked or unavailable in real time
          const unavailableNow = new Set(
            data.seats.filter((s) => s.status !== 'available').map((s) => s.seatNumber)
          );
          const dropped = selectedRef.current.filter((num) => unavailableNow.has(num));
          if (dropped.length > 0) {
            setSelectedIds((prev) => prev.filter((num) => !unavailableNow.has(num)));
            showToast(
              `Seat(s) ${dropped.join(', ')} were just reserved by another viewer and removed from your selection.`,
              'info'
            );
          }
        }
      } catch {
        // Ignore malformed keep-alive frames
      }
    };

    return () => {
      active = false;
      source.close();
    };
  }, [showId, showToast]);

  const rowsByCategory = useMemo(() => {
    const rowMap = new Map<string, Seat[]>();
    for (const seat of seats) {
      const list = rowMap.get(seat.row) || [];
      list.push(seat);
      rowMap.set(seat.row, list);
    }
    const orderedRows = Array.from(rowMap.entries())
      .map(([row, rowSeats]) => ({
        row,
        category: rowSeats[0]?.category || 'Regular',
        price: rowSeats[0]?.price || 0,
        seats: [...rowSeats].sort((a, b) => a.col - b.col),
      }))
      .sort((a, b) => a.row.localeCompare(b.row));

    const groups: { category: SeatCategory; price: number; rows: typeof orderedRows }[] = [];
    for (const cat of ['Regular', 'Premium', 'Recliner'] as SeatCategory[]) {
      const matching = orderedRows.filter((r) => r.category === cat);
      if (matching.length > 0) {
        groups.push({ category: cat, price: matching[0].price, rows: matching });
      }
    }
    return groups;
  }, [seats]);

  const selectedSeats = useMemo(
    () =>
      seats
        .filter((s) => selectedIds.includes(s.seatNumber))
        .sort((a, b) => a.seatNumber.localeCompare(b.seatNumber)),
    [seats, selectedIds]
  );

  const subtotal = useMemo(() => selectedSeats.reduce((sum, s) => sum + s.price, 0), [selectedSeats]);
  const convenienceFee = selectedSeats.length * feePerTicket;
  const totalAmount = subtotal + convenienceFee;

  const toggleSeat = (seat: Seat) => {
    if (seat.status !== 'available') return;
    setSelectedIds((prev) => {
      if (prev.includes(seat.seatNumber)) {
        return prev.filter((id) => id !== seat.seatNumber);
      }
      if (prev.length >= MAX_SEATS) {
        showToast(`You can select up to ${MAX_SEATS} seats per booking.`, 'info');
        return prev;
      }
      return [...prev, seat.seatNumber];
    });
  };

  const handleProceedToPayment = () => {
    if (selectedSeats.length === 0) {
      showToast('Select at least one seat to continue.', 'error');
      return;
    }
    if (!isAuthenticated) {
      showToast('Please sign in to complete your ticket booking.', 'info');
      navigate({ page: 'auth', mode: 'login', redirectAfter: { page: 'book', showId } });
      return;
    }
    setStep('payment');
  };

  const handleConfirmBooking = async () => {
    if (!isAuthenticated) {
      navigate({ page: 'auth', mode: 'login', redirectAfter: { page: 'book', showId } });
      return;
    }
    setProcessing(true);
    try {
      const res = await api.createBooking({
        showId,
        seatNumbers: selectedSeats.map((s) => s.seatNumber),
        paymentMethod,
      });
      showToast(`Booking ${res.booking.bookingId} confirmed!`, 'success');
      navigate({ page: 'confirmation', bookingId: res.booking.bookingId });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        showToast(err.message, 'error');
        const refreshed = await api.getShowDetails(showId);
        setSeats(refreshed.seats);
        const bookedSet = new Set(
          refreshed.seats.filter((s) => s.status !== 'available').map((s) => s.seatNumber)
        );
        setSelectedIds((prev) => prev.filter((id) => !bookedSet.has(id)));
        setStep('select');
      } else {
        showToast(err instanceof Error ? err.message : 'Unable to complete booking.', 'error');
      }
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 space-y-6">
        <div className="h-24 rounded-xl bg-[#111622] animate-pulse" />
        <div className="h-96 rounded-xl bg-[#111622] animate-pulse" />
      </div>
    );
  }

  if (error || !show || !movie || !cinema) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h2 className="text-2xl font-bold text-white">{error || 'Show unavailable'}</h2>
        <button
          type="button"
          onClick={() => navigate({ page: 'home' })}
          className="rounded-lg bg-[#E11D48] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to Movies
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080B12] pb-20">
      {/* Compact Show Header */}
      <div className="border-b border-white/[0.08] bg-[#0B0F19]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => navigate({ page: 'movie', movieId: movie.movieId })}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {movie.title}
            </button>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              {step === 'select' ? 'Select Your Seats' : 'Review & Confirm Payment'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 tabular-nums">
              {cinema.cinemaName} · Screen {show.screenNumber} · {formatDateShort(show.showDate)} · {show.showTime}
            </p>
          </div>
          <div className="text-xs text-slate-400 tabular-nums">
            <span className="font-medium text-emerald-400">
              {seats.filter((s) => s.status === 'available').length}
            </span>{' '}
            of {seats.length} seats available
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start">
        {step === 'select' ? (
          <section className="rounded-2xl border border-white/[0.08] bg-[#0E131F] p-4 sm:p-8 space-y-8 overflow-x-auto">
            {/* Screen indicator */}
            <div className="min-w-[540px] max-w-2xl mx-auto text-center space-y-2">
              <div className="h-3 w-full rounded-t-[100%] border-t-2 border-rose-500/80 cinema-screen-arc" />
              <p className="text-[11px] font-medium tracking-[0.22em] text-slate-400">
                SCREEN THIS WAY
              </p>
            </div>

            {/* Seating rows grouped by category */}
            <div className="min-w-[540px] max-w-3xl mx-auto space-y-8">
              {rowsByCategory.map((group) => (
                <div key={group.category} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5 text-xs">
                    <span className="font-semibold text-slate-200">{group.category}</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {formatCurrency(group.price)} per seat
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {group.rows.map((r) => (
                      <div key={r.row} className="flex items-center justify-center gap-2">
                        <span className="w-6 text-xs font-mono font-semibold text-slate-400 text-center shrink-0">
                          {r.row}
                        </span>
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          {r.seats.map((seat, idx) => {
                            const isSelected = selectedIds.includes(seat.seatNumber);
                            const isAisle = idx === Math.floor(r.seats.length / 2) - 1;

                            let styleClass = '';
                            let statusLabel = 'Available';
                            if (seat.status === 'booked') {
                              styleClass =
                                'bg-red-600/85 border-red-500 text-white cursor-not-allowed opacity-90';
                              statusLabel = 'Booked';
                            } else if (seat.status === 'unavailable') {
                              styleClass =
                                'bg-slate-700/70 border-slate-600 text-slate-400 cursor-not-allowed';
                              statusLabel = 'Unavailable';
                            } else if (isSelected) {
                              styleClass =
                                'bg-amber-400 border-amber-300 text-slate-950 font-bold shadow-[0_0_12px_rgba(251,191,36,0.45)] scale-105';
                              statusLabel = 'Selected';
                            } else {
                              styleClass =
                                'bg-emerald-600/20 border-emerald-500/70 text-emerald-200 hover:bg-emerald-500/40 hover:border-emerald-400';
                            }

                            const sizeClass =
                              seat.category === 'Recliner'
                                ? 'h-9 w-9 sm:h-10 sm:w-10 rounded-t-lg rounded-b-sm'
                                : 'h-8 w-8 sm:h-9 sm:w-9 rounded-t-md rounded-b-sm';

                            return (
                              <button
                                key={seat.seatId}
                                type="button"
                                disabled={seat.status !== 'available'}
                                onClick={() => toggleSeat(seat)}
                                title={`${seat.seatNumber} · ${seat.category} · ${formatCurrency(seat.price)} · ${statusLabel}`}
                                aria-label={`Seat ${seat.seatNumber}, ${seat.category}, ${formatCurrency(seat.price)}, ${statusLabel}`}
                                aria-pressed={isSelected}
                                className={`border text-[11px] font-mono transition-all duration-150 flex items-center justify-center shrink-0 tabular-nums ${sizeClass} ${styleClass} ${
                                  isAisle ? 'mr-4 sm:mr-6' : ''
                                }`}
                              >
                                {seat.col}
                              </button>
                            );
                          })}
                        </div>
                        <span className="w-6 text-xs font-mono font-semibold text-slate-400 text-center shrink-0">
                          {r.row}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Seat Legend (Color + Explicit Label) */}
            <div className="min-w-[540px] flex flex-wrap items-center justify-center gap-6 pt-5 border-t border-white/[0.08] text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded border border-emerald-500/70 bg-emerald-600/20 inline-block" />
                <span>Available (Green)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded border border-amber-300 bg-amber-400 inline-block" />
                <span>Selected (Yellow)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded border border-red-500 bg-red-600/85 inline-block" />
                <span>Booked (Red)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-5 w-5 rounded border border-slate-600 bg-slate-700/70 inline-block" />
                <span>Unavailable (Grey)</span>
              </div>
            </div>
          </section>
        ) : (
          /* Simulated Payment & Review Step */
          <section className="rounded-2xl border border-white/[0.08] bg-[#111622] p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Simulated Payment</h2>
                <p className="text-sm text-slate-400">
                  Academic demo checkout — no real money will be charged.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep('select')}
                className="text-xs font-medium text-rose-400 hover:text-rose-300 whitespace-nowrap"
              >
                Change Seats
              </button>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0B0F19] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="block text-xs text-slate-400">Customer Name</span>
                <span className="text-white font-medium">{user?.name}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Email Receipt To</span>
                <span className="text-white font-medium truncate block">{user?.email}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Movie</span>
                <span className="text-white font-medium">{movie.title}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400">Showtime</span>
                <span className="text-white font-medium tabular-nums">
                  {formatDateShort(show.showDate)}, {show.showTime}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-300">Select Payment Method</p>
              {[
                { id: 'UPI (Simulated)', desc: 'Instant demo UPI confirmation', Icon: Smartphone },
                { id: 'Credit / Debit Card (Simulated)', desc: 'Mock card authorization', Icon: CreditCard },
                { id: 'Net Banking (Simulated)', desc: 'Simulated bank transfer', Icon: Landmark },
              ].map(({ id, desc, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaymentMethod(id)}
                  className={`w-full flex items-center gap-4 rounded-xl border p-4 text-left transition-colors ${
                    paymentMethod === id
                      ? 'border-rose-500 bg-rose-500/10'
                      : 'border-white/10 bg-[#0B0F19] hover:border-white/20'
                  }`}
                >
                  <Icon className={`h-5 w-5 shrink-0 ${paymentMethod === id ? 'text-rose-400' : 'text-slate-400'}`} />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-white">{id}</p>
                    <p className="text-xs text-slate-400">{desc}</p>
                  </div>
                  {paymentMethod === id && <CheckCircle2 className="h-5 w-5 text-rose-400 shrink-0" />}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400 pt-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Seats are locked atomically on the server to prevent duplicate bookings.</span>
            </div>
          </section>
        )}

        {/* Sticky Booking Summary Sidebar */}
        <aside className="rounded-2xl border border-white/[0.08] bg-[#111622] p-6 space-y-5 lg:sticky lg:top-24">
          <div className="border-b border-white/[0.08] pb-4">
            <h2 className="font-display text-lg font-bold text-white">Booking Summary</h2>
            <p className="text-xs text-slate-400 mt-0.5">{movie.title} · {movie.certificate}</p>
          </div>

          {selectedSeats.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              Click available green seats on the seating chart to add tickets.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {selectedSeats.map((s) => (
                  <div key={s.seatId} className="flex items-center justify-between text-sm tabular-nums">
                    <div>
                      <span className="font-mono font-semibold text-amber-300">{s.seatNumber}</span>
                      <span className="ml-2 text-xs text-slate-400">{s.category}</span>
                    </div>
                    <span className="text-slate-200 font-mono">{formatCurrency(s.price)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-white/[0.08] pt-4 text-sm tabular-nums">
                <div className="flex justify-between text-slate-400">
                  <span>Tickets ({selectedSeats.length})</span>
                  <span className="font-mono">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Convenience Fee ({selectedSeats.length} × {formatCurrency(feePerTicket)})</span>
                  <span className="font-mono">{formatCurrency(convenienceFee)}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-white pt-2 border-t border-white/[0.08]">
                  <span>Total Amount</span>
                  <span className="font-mono text-rose-400">{formatCurrency(totalAmount)}</span>
                </div>
              </div>
            </div>
          )}

          {step === 'select' ? (
            <button
              type="button"
              disabled={selectedSeats.length === 0}
              onClick={handleProceedToPayment}
              className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-3 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              {selectedSeats.length === 0
                ? 'Select Seats to Continue'
                : `Proceed to Pay ${formatCurrency(totalAmount)}`}
            </button>
          ) : (
            <button
              type="button"
              disabled={processing}
              onClick={handleConfirmBooking}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-3 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60 transition-all"
            >
              <Lock className="h-4 w-4" />
              {processing ? 'Confirming Booking...' : `Confirm & Pay ${formatCurrency(totalAmount)}`}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
