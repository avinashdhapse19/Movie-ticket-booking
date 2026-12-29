import {
  Building2,
  CalendarClock,
  Film,
  LayoutDashboard,
  MessageSquare,
  Pencil,
  Plus,
  Star,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatCurrency, formatDateShort, formatDateTime, formatDuration } from '../lib/format';
import type { AdminStats, Booking, Cinema, Feedback, Movie, Show, UserProfile } from '../types';

type AdminTab = 'overview' | 'movies' | 'cinemas' | 'shows' | 'bookings' | 'customers' | 'feedback';

interface MovieFormState {
  movieId?: string;
  title: string;
  tagline: string;
  description: string;
  genre: string;
  language: string;
  duration: number;
  posterUrl: string;
  rating: number;
  releaseDate: string;
  status: 'showing' | 'upcoming';
  director: string;
  cast: string;
  certificate: string;
  format: string;
}

const EMPTY_MOVIE_FORM: MovieFormState = {
  title: '',
  tagline: '',
  description: '',
  genre: 'Drama',
  language: 'English',
  duration: 125,
  posterUrl: '',
  rating: 8.0,
  releaseDate: new Date().toISOString().slice(0, 10),
  status: 'showing',
  director: '',
  cast: '',
  certificate: 'UA 13+',
  format: '2D / Dolby Atmos',
};

export function AdminDashboardPage({ navigate }: { navigate: (route: AppRoute) => void }) {
  const { isAuthenticated, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);

  // Movie modal form
  const [showMovieForm, setShowMovieForm] = useState(false);
  const [movieForm, setMovieForm] = useState<MovieFormState>(EMPTY_MOVIE_FORM);
  const [savingMovie, setSavingMovie] = useState(false);

  // Cinema form
  const [cinemaName, setCinemaName] = useState('');
  const [cinemaLocation, setCinemaLocation] = useState('');
  const [cinemaScreens, setCinemaScreens] = useState(4);
  const [cinemaAmenities, setCinemaAmenities] = useState('IMAX Laser, Dolby Atmos, Recliner Seats');

  // Show form
  const [showMovieId, setShowMovieId] = useState('');
  const [showCinemaId, setShowCinemaId] = useState('');
  const [showScreen, setShowScreen] = useState(1);
  const [showDate, setShowDate] = useState(new Date().toISOString().slice(0, 10));
  const [showTime, setShowTime] = useState('07:30 PM');
  const [regPrice, setRegPrice] = useState(220);
  const [premPrice, setPremPrice] = useState(340);
  const [recPrice, setRecPrice] = useState(520);

  // Pricing inline edit modal
  const [editingPricingShow, setEditingPricingShow] = useState<Show | null>(null);
  const [editReg, setEditReg] = useState(220);
  const [editPrem, setEditPrem] = useState(340);
  const [editRec, setEditRec] = useState(520);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [statsRes, overviewRes] = await Promise.all([
        api.getAdminStats(),
        api.getAdminOverview(),
      ]);
      setStats(statsRes.stats);
      setMovies(overviewRes.movies);
      setCinemas(overviewRes.cinemas);
      setShows(overviewRes.shows);
      setBookings(overviewRes.bookings);
      setCustomers(overviewRes.customers);
      setFeedback(overviewRes.feedback);
      if (!showMovieId && overviewRes.movies[0]) setShowMovieId(overviewRes.movies[0].movieId);
      if (!showCinemaId && overviewRes.cinemas[0]) setShowCinemaId(overviewRes.cinemas[0].cinemaId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !isAdmin) {
      navigate({ page: 'auth', mode: 'admin', redirectAfter: { page: 'admin' } });
      return;
    }
    void loadAll();
  }, [isAuthenticated, isAdmin]);

  if (!isAuthenticated || !isAdmin) return null;

  const openNewMovie = () => {
    setMovieForm(EMPTY_MOVIE_FORM);
    setShowMovieForm(true);
  };

  const openEditMovie = (m: Movie) => {
    setMovieForm({
      movieId: m.movieId,
      title: m.title,
      tagline: m.tagline || '',
      description: m.description,
      genre: m.genre,
      language: m.language,
      duration: m.duration,
      posterUrl: m.posterUrl || '',
      rating: m.rating,
      releaseDate: m.releaseDate,
      status: m.status,
      director: m.director,
      cast: m.cast.join(', '),
      certificate: m.certificate,
      format: m.format,
    });
    setShowMovieForm(true);
  };

  const handleSaveMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMovie(true);
    try {
      const payload = {
        ...movieForm,
        cast: movieForm.cast.split(',').map((s) => s.trim()).filter(Boolean),
      };
      if (movieForm.movieId) {
        await api.updateMovie(movieForm.movieId, payload);
        showToast('Movie updated successfully.', 'success');
      } else {
        await api.createMovie(payload);
        showToast('Movie added to catalog.', 'success');
      }
      setShowMovieForm(false);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save movie.', 'error');
    } finally {
      setSavingMovie(false);
    }
  };

  const handleDeleteMovie = async (movieId: string, title: string) => {
    try {
      await api.deleteMovie(movieId);
      showToast(`Deleted "${title}" and its shows.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete movie.', 'error');
    }
  };

  const handleAddCinema = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCinema({
        cinemaName: cinemaName.trim(),
        location: cinemaLocation.trim(),
        totalScreens: Number(cinemaScreens),
        amenities: cinemaAmenities.split(',').map((a) => a.trim()).filter(Boolean),
      });
      setCinemaName('');
      setCinemaLocation('');
      showToast('Cinema added successfully.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add cinema.', 'error');
    }
  };

  const handleDeleteCinema = async (cinemaId: string) => {
    try {
      await api.deleteCinema(cinemaId);
      showToast('Cinema removed.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove cinema.', 'error');
    }
  };

  const handleAddShow = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createShow({
        movieId: showMovieId,
        cinemaId: showCinemaId,
        screenNumber: Number(showScreen),
        showDate,
        showTime: showTime.trim(),
        regularPrice: Number(regPrice),
        premiumPrice: Number(premPrice),
        reclinerPrice: Number(recPrice),
      });
      showToast('Show scheduled with 96 live seats.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create show.', 'error');
    }
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPricingShow) return;
    try {
      await api.updateShowPricing(editingPricingShow.showId, {
        regularPrice: Number(editReg),
        premiumPrice: Number(editPrem),
        reclinerPrice: Number(editRec),
      });
      showToast('Seat pricing updated and synced live.', 'success');
      setEditingPricingShow(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update pricing.', 'error');
    }
  };

  const handleDeleteShow = async (showId: string) => {
    try {
      await api.deleteShow(showId);
      showToast('Show removed.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete show.', 'error');
    }
  };

  const handleAdminCancelBooking = async (bookingId: string) => {
    try {
      await api.cancelBooking(bookingId, 'Cancelled by administrator');
      showToast(`Booking ${bookingId} cancelled and seats released.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel booking.', 'error');
    }
  };

  const handleDeleteFeedback = async (feedbackId: string) => {
    try {
      await api.deleteFeedback(feedbackId);
      showToast('Review removed.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove review.', 'error');
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; Icon: React.ElementType }> = [
    { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { id: 'movies', label: 'Movies', Icon: Film },
    { id: 'cinemas', label: 'Cinemas', Icon: Building2 },
    { id: 'shows', label: 'Shows & Pricing', Icon: CalendarClock },
    { id: 'bookings', label: 'Bookings', Icon: Ticket },
    { id: 'customers', label: 'Customers', Icon: Users },
    { id: 'feedback', label: 'Feedback', Icon: MessageSquare },
  ];

  const maxRevenue = Math.max(...(stats?.revenueByMovie.map((m) => m.revenue) || [1]), 1);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#080B12] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#0B0F19] p-4 space-y-2">
        <p className="px-3 pb-2 text-xs font-medium text-slate-400">Admin Console</p>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {navItems.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#E11D48] text-white'
                    : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 space-y-8 min-w-0">
        {loading && !stats ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 rounded-xl bg-[#111622] animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* OVERVIEW */}
            {tab === 'overview' && stats && (
              <div className="space-y-8">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Dashboard Overview</h1>
                  <p className="text-sm text-slate-400 mt-1">
                    Live bookings, revenue, catalog health, and customer ratings
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-5">
                    <p className="text-xs text-slate-400">Net Revenue</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                      {formatCurrency(stats.totalRevenue)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      Refunded: {formatCurrency(stats.refundedAmount)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-5">
                    <p className="text-xs text-slate-400">Confirmed Bookings</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                      {stats.confirmedBookings}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {stats.cancelledBookings} cancelled · {stats.totalBookings} total
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-5">
                    <p className="text-xs text-slate-400">Active Movies & Shows</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                      {stats.showingMovies} / {stats.totalShows}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {stats.upcomingMovies} upcoming · {stats.totalCinemas} cinemas
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-5">
                    <p className="text-xs text-slate-400">Customers & Ratings</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-amber-400 tabular-nums">
                      {stats.totalCustomers}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {stats.averageRating.toFixed(1)}/5 avg ({stats.totalFeedback} reviews)
                    </p>
                  </div>
                </div>

                {/* Revenue breakdown + recent bookings */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-6 space-y-4">
                    <h2 className="font-display text-lg font-semibold text-white">Revenue by Movie</h2>
                    {stats.revenueByMovie.length === 0 ? (
                      <p className="text-sm text-slate-400 py-8 text-center">
                        No confirmed ticket sales yet. Revenue bars will appear as customers book tickets.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {stats.revenueByMovie.map((item) => (
                          <div key={item.movieTitle} className="space-y-1.5">
                            <div className="flex justify-between text-sm tabular-nums">
                              <span className="text-slate-200 font-medium truncate pr-2">{item.movieTitle}</span>
                              <span className="font-mono text-slate-300 shrink-0">
                                {formatCurrency(item.revenue)} ({item.tickets} tix)
                              </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-[#0B0F19] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#E11D48] to-[#F43F5E]"
                                style={{ width: `${Math.max(4, Math.round((item.revenue / maxRevenue) * 100))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-6 space-y-4">
                    <h2 className="font-display text-lg font-semibold text-white">Recent Bookings</h2>
                    {stats.recentBookings.length === 0 ? (
                      <p className="text-sm text-slate-400 py-8 text-center">No bookings recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-white/[0.06]">
                        {stats.recentBookings.map((b) => (
                          <div key={b.bookingId} className="py-3 flex items-center justify-between gap-3 text-sm">
                            <div className="min-w-0">
                              <p className="text-white font-medium truncate">{b.movieTitle}</p>
                              <p className="text-xs text-slate-400 tabular-nums truncate">
                                {b.bookingId} · {b.customerName} · {b.selectedSeats.join(', ')}
                              </p>
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <p className="font-mono text-white font-semibold">{formatCurrency(b.totalAmount)}</p>
                              <p className={`text-[11px] ${b.bookingStatus === 'Cancelled' ? 'text-rose-400' : 'text-emerald-400'}`}>
                                {b.bookingStatus}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* MOVIES */}
            {tab === 'movies' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-white">Manage Movies</h1>
                    <p className="text-sm text-slate-400">Add, edit, or remove films from the catalog</p>
                  </div>
                  <button
                    type="button"
                    onClick={openNewMovie}
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    Add Movie
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#111622]">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-[#0B0F19] text-xs text-slate-400">
                      <tr>
                        <th className="px-4 py-3 font-medium">Title</th>
                        <th className="px-4 py-3 font-medium">Genre / Lang</th>
                        <th className="px-4 py-3 font-medium">Duration</th>
                        <th className="px-4 py-3 font-medium">Rating</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {movies.map((m) => (
                        <tr key={m.movieId} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3">
                            <p className="font-medium text-white">{m.title}</p>
                            <p className="text-xs text-slate-400">{m.director}</p>
                          </td>
                          <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                            {m.genre} · {m.language}
                          </td>
                          <td className="px-4 py-3 text-slate-300 tabular-nums whitespace-nowrap">
                            {formatDuration(m.duration)}
                          </td>
                          <td className="px-4 py-3 text-amber-400 font-mono tabular-nums">
                            {m.rating.toFixed(1)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={m.status === 'showing' ? 'text-emerald-400 text-xs font-medium' : 'text-slate-400 text-xs font-medium'}>
                              {m.status === 'showing' ? 'Now Showing' : 'Upcoming'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditMovie(m)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white mr-1"
                              aria-label={`Edit ${m.title}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMovie(m.movieId, m.title)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15"
                              aria-label={`Delete ${m.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* CINEMAS */}
            {tab === 'cinemas' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">Manage Cinemas</h1>
                  <p className="text-sm text-slate-400">Add new multiplex venues and monitor screen counts</p>
                </div>

                <form onSubmit={handleAddCinema} className="rounded-xl border border-white/[0.08] bg-[#111622] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Cinema Name</label>
                    <input
                      required
                      value={cinemaName}
                      onChange={(e) => setCinemaName(e.target.value)}
                      placeholder="CineBook Luxe"
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Location</label>
                    <input
                      required
                      value={cinemaLocation}
                      onChange={(e) => setCinemaLocation(e.target.value)}
                      placeholder="City Center, Pune"
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Total Screens</label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      required
                      value={cinemaScreens}
                      onChange={(e) => setCinemaScreens(Number(e.target.value))}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-4 py-2 text-sm font-semibold text-white whitespace-nowrap h-[38px]"
                  >
                    Add Cinema
                  </button>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="block text-xs text-slate-400 mb-1.5">Amenities (comma-separated)</label>
                    <input
                      value={cinemaAmenities}
                      onChange={(e) => setCinemaAmenities(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {cinemas.map((c) => (
                    <div key={c.cinemaId} className="rounded-xl border border-white/[0.08] bg-[#111622] p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-1">
                        <h3 className="font-semibold text-white">{c.cinemaName}</h3>
                        <p className="text-sm text-slate-400">{c.location}</p>
                        <p className="text-xs text-slate-300 tabular-nums pt-2">{c.totalScreens} Screens · {c.amenities.join(', ')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCinema(c.cinemaId)}
                        className="self-start inline-flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove Cinema
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SHOWS & PRICING */}
            {tab === 'shows' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">Shows & Seat Pricing</h1>
                  <p className="text-sm text-slate-400">Schedule new screenings and adjust Regular, Premium, and Recliner fares</p>
                </div>

                <form onSubmit={handleAddShow} className="rounded-xl border border-white/[0.08] bg-[#111622] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Movie</label>
                    <select
                      required
                      value={showMovieId}
                      onChange={(e) => setShowMovieId(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                    >
                      {movies.map((m) => (
                        <option key={m.movieId} value={m.movieId}>{m.title}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Cinema</label>
                    <select
                      required
                      value={showCinemaId}
                      onChange={(e) => setShowCinemaId(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                    >
                      {cinemas.map((c) => (
                        <option key={c.cinemaId} value={c.cinemaId}>{c.cinemaName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Show Date</label>
                    <input
                      type="date"
                      required
                      value={showDate}
                      onChange={(e) => setShowDate(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Show Time</label>
                    <input
                      required
                      value={showTime}
                      onChange={(e) => setShowTime(e.target.value)}
                      placeholder="07:30 PM"
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Screen #</label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={showScreen}
                      onChange={(e) => setShowScreen(Number(e.target.value))}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Regular (₹)</label>
                    <input
                      type="number"
                      min={50}
                      value={regPrice}
                      onChange={(e) => setRegPrice(Number(e.target.value))}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Premium (₹)</label>
                    <input
                      type="number"
                      min={50}
                      value={premPrice}
                      onChange={(e) => setPremPrice(Number(e.target.value))}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Recliner (₹)</label>
                    <input
                      type="number"
                      min={50}
                      value={recPrice}
                      onChange={(e) => setRecPrice(Number(e.target.value))}
                      className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                    <button
                      type="submit"
                      className="rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-5 py-2.5 text-sm font-semibold text-white"
                    >
                      Schedule Show
                    </button>
                  </div>
                </form>

                <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#111622]">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-[#0B0F19] text-xs text-slate-400">
                      <tr>
                        <th className="px-4 py-3 font-medium">Movie</th>
                        <th className="px-4 py-3 font-medium">Cinema / Screen</th>
                        <th className="px-4 py-3 font-medium">Date & Time</th>
                        <th className="px-4 py-3 font-medium">Pricing (Reg / Prem / Rec)</th>
                        <th className="px-4 py-3 font-medium">Availability</th>
                        <th className="px-4 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {shows.map((s) => (
                        <tr key={s.showId} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-medium text-white whitespace-nowrap">{s.movieTitle}</td>
                          <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                            {s.cinemaName} · Scr {s.screenNumber}
                          </td>
                          <td className="px-4 py-3 text-slate-300 tabular-nums whitespace-nowrap">
                            {formatDateShort(s.showDate)} · {s.showTime}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-200 tabular-nums whitespace-nowrap">
                            ₹{s.seatConfiguration.regularPrice} / ₹{s.seatConfiguration.premiumPrice} / ₹{s.seatConfiguration.reclinerPrice}
                          </td>
                          <td className="px-4 py-3 text-xs text-emerald-400 tabular-nums whitespace-nowrap">
                            {s.availableCount} / {s.totalCount} open
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPricingShow(s);
                                setEditReg(s.seatConfiguration.regularPrice);
                                setEditPrem(s.seatConfiguration.premiumPrice);
                                setEditRec(s.seatConfiguration.reclinerPrice);
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white mr-1"
                              aria-label="Edit seat pricing"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteShow(s.showId)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15"
                              aria-label="Delete show"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* BOOKINGS */}
            {tab === 'bookings' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">All Bookings</h1>
                  <p className="text-sm text-slate-400">Monitor customer ticket transactions and status</p>
                </div>
                {bookings.length === 0 ? (
                  <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-10 text-center text-sm text-slate-400">
                    No ticket bookings have been placed yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#111622]">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-white/[0.08] bg-[#0B0F19] text-xs text-slate-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">Booking ID</th>
                          <th className="px-4 py-3 font-medium">Customer</th>
                          <th className="px-4 py-3 font-medium">Movie & Show</th>
                          <th className="px-4 py-3 font-medium">Seats</th>
                          <th className="px-4 py-3 font-medium">Total</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {bookings.map((b) => (
                          <tr key={b.bookingId} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3 font-mono text-xs text-slate-200 whitespace-nowrap">{b.bookingId}</td>
                            <td className="px-4 py-3">
                              <p className="text-white font-medium">{b.customerName}</p>
                              <p className="text-xs text-slate-400">{b.customerEmail}</p>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <p className="text-white">{b.movieTitle}</p>
                              <p className="text-xs text-slate-400 tabular-nums">{formatDateShort(b.showDate)} · {b.showTime}</p>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-amber-300 whitespace-nowrap">
                              {b.selectedSeats.join(', ')}
                            </td>
                            <td className="px-4 py-3 font-mono text-white tabular-nums whitespace-nowrap">
                              {formatCurrency(b.totalAmount)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={b.bookingStatus === 'Cancelled' ? 'text-rose-400 text-xs font-medium' : 'text-emerald-400 text-xs font-medium'}>
                                {b.bookingStatus}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => navigate({ page: 'confirmation', bookingId: b.bookingId })}
                                className="text-xs text-slate-300 hover:text-white mr-3"
                              >
                                Receipt
                              </button>
                              {b.bookingStatus === 'Confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => handleAdminCancelBooking(b.bookingId)}
                                  className="text-xs text-rose-400 hover:text-rose-300"
                                >
                                  Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* CUSTOMERS */}
            {tab === 'customers' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">Customers</h1>
                  <p className="text-sm text-slate-400">Registered customer accounts</p>
                </div>
                {customers.length === 0 ? (
                  <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-10 text-center text-sm text-slate-400">
                    No customer accounts registered yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#111622]">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-white/[0.08] bg-[#0B0F19] text-xs text-slate-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">Name</th>
                          <th className="px-4 py-3 font-medium">Email</th>
                          <th className="px-4 py-3 font-medium">Phone</th>
                          <th className="px-4 py-3 font-medium">Joined</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {customers.map((c) => (
                          <tr key={c.userId}>
                            <td className="px-4 py-3 font-medium text-white">{c.name}</td>
                            <td className="px-4 py-3 text-slate-300">{c.email}</td>
                            <td className="px-4 py-3 text-slate-400 tabular-nums">{c.phone || '—'}</td>
                            <td className="px-4 py-3 text-slate-400 tabular-nums">{formatDateTime(c.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* FEEDBACK */}
            {tab === 'feedback' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-2xl font-bold text-white">Customer Feedback</h1>
                  <p className="text-sm text-slate-400">Monitor audience ratings and moderate submitted reviews</p>
                </div>
                <div className="space-y-3">
                  {feedback.map((f) => (
                    <article key={f.feedbackId} className="rounded-xl border border-white/[0.08] bg-[#111622] p-5 flex items-start justify-between gap-4">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 text-sm">
                          <span className="font-semibold text-white">{f.movieTitle}</span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-300">{f.userName}</span>
                          <span className="text-slate-600">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-400 tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-amber-400" />
                            {f.rating}/5
                          </span>
                        </div>
                        <p className="text-sm text-slate-300">{f.review}</p>
                        <p className="text-xs text-slate-500 tabular-nums">{formatDateTime(f.createdAt)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteFeedback(f.feedbackId)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15 shrink-0"
                        aria-label="Delete review"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Add/Edit Movie Modal */}
      {showMovieForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveMovie}
            className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#111622] p-6 space-y-4 shadow-2xl my-8"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h2 className="font-display text-xl font-bold text-white">
                {movieForm.movieId ? 'Edit Movie' : 'Add New Movie'}
              </h2>
              <button type="button" onClick={() => setShowMovieForm(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Title</label>
                <input required value={movieForm.title} onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Director</label>
                <input value={movieForm.director} onChange={(e) => setMovieForm({ ...movieForm, director: e.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Genre</label>
                <input required value={movieForm.genre} onChange={(e) => setMovieForm({ ...movieForm, genre: e.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Language</label>
                <input required value={movieForm.language} onChange={(e) => setMovieForm({ ...movieForm, language: e.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Duration (minutes)</label>
                <input type="number" min={30} max={360} value={movieForm.duration} onChange={(e) => setMovieForm({ ...movieForm, duration: Number(e.target.value) })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Rating (1–10)</label>
                <input type="number" step="0.1" min={1} max={10} value={movieForm.rating} onChange={(e) => setMovieForm({ ...movieForm, rating: Number(e.target.value) })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Release Date</label>
                <input type="date" value={movieForm.releaseDate} onChange={(e) => setMovieForm({ ...movieForm, releaseDate: e.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Status</label>
                <select value={movieForm.status} onChange={(e) => setMovieForm({ ...movieForm, status: e.target.value as 'showing' | 'upcoming' })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white">
                  <option value="showing">Now Showing</option>
                  <option value="upcoming">Upcoming</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Poster URL (optional — leave blank for styled poster card)</label>
                <input value={movieForm.posterUrl} onChange={(e) => setMovieForm({ ...movieForm, posterUrl: e.target.value })} placeholder="https://..." className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Cast (comma-separated)</label>
                <input value={movieForm.cast} onChange={(e) => setMovieForm({ ...movieForm, cast: e.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Description / Storyline</label>
                <textarea required rows={3} value={movieForm.description} onChange={(e) => setMovieForm({ ...movieForm, description: e.target.value })} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white resize-none" />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setShowMovieForm(false)} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200">
                Cancel
              </button>
              <button type="submit" disabled={savingMovie} className="rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {savingMovie ? 'Saving...' : 'Save Movie'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Show Seat Pricing Modal */}
      {editingPricingShow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSavePricing} className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#111622] p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Update Seat Prices</h2>
            <p className="text-xs text-slate-400">
              {editingPricingShow.movieTitle} · {formatDateShort(editingPricingShow.showDate)} {editingPricingShow.showTime}
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Regular Seat Price (₹)</label>
              <input type="number" min={50} value={editReg} onChange={(e) => setEditReg(Number(e.target.value))} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Premium Seat Price (₹)</label>
              <input type="number" min={50} value={editPrem} onChange={(e) => setEditPrem(Number(e.target.value))} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Recliner Seat Price (₹)</label>
              <input type="number" min={50} value={editRec} onChange={(e) => setEditRec(Number(e.target.value))} className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3 py-2 text-sm text-white tabular-nums" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingPricingShow(null)} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-[#E11D48] px-4 py-2 text-sm font-semibold text-white">
                Save Prices
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
