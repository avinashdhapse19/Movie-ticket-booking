import { ArrowLeft, Calendar, Clock, MapPin, MessageSquare, Star, Ticket } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { MoviePoster } from '../components/MoviePoster';
import type { AppRoute } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import {
  formatCurrency,
  formatDateFull,
  formatDateShort,
  formatDateTime,
  formatDuration,
  isSafeImageSrc,
} from '../lib/format';
import type { Cinema, Feedback, Movie, Show } from '../types';

interface MovieDetailsPageProps {
  movieId: string;
  navigate: (route: AppRoute) => void;
}

export function MovieDetailsPage({ movieId, navigate }: MovieDetailsPageProps) {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const [movie, setMovie] = useState<Movie | null>(null);
  const [shows, setShows] = useState<Show[]>([]);
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [feedbackList, setFeedbackList] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedCinemaId, setSelectedCinemaId] = useState<string>('all');

  // Review form state
  const [rating, setRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadMovie = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMovieDetails(movieId);
      setMovie(res.movie);
      setShows(res.shows);
      setCinemas(res.cinemas);
      setFeedbackList(res.feedback);
      const dates = Array.from(new Set(res.shows.map((s) => s.showDate))).sort();
      if (dates.length > 0) {
        setSelectedDate((prev) => (dates.includes(prev) ? prev : dates[0]));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load movie details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMovie();
  }, [movieId]);

  const availableDates = useMemo(
    () => Array.from(new Set(shows.map((s) => s.showDate))).sort(),
    [shows]
  );

  const filteredShowsByCinema = useMemo(() => {
    const filtered = shows.filter((s) => {
      if (selectedDate && s.showDate !== selectedDate) return false;
      if (selectedCinemaId !== 'all' && s.cinemaId !== selectedCinemaId) return false;
      return true;
    });

    const grouped = new Map<string, { cinema: Cinema; shows: Show[] }>();
    for (const s of filtered) {
      const cinema = cinemas.find((c) => c.cinemaId === s.cinemaId) || {
        cinemaId: s.cinemaId,
        cinemaName: s.cinemaName || 'CineBook Venue',
        location: s.cinemaLocation || '',
        totalScreens: 1,
        amenities: [],
      };
      const existing = grouped.get(cinema.cinemaId);
      if (existing) {
        existing.shows.push(s);
      } else {
        grouped.set(cinema.cinemaId, { cinema, shows: [s] });
      }
    }
    return Array.from(grouped.values());
  }, [shows, cinemas, selectedDate, selectedCinemaId]);

  const averageUserRating = useMemo(() => {
    if (feedbackList.length === 0) return null;
    return Number((feedbackList.reduce((sum, f) => sum + f.rating, 0) / feedbackList.length).toFixed(1));
  }, [feedbackList]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate({ page: 'auth', mode: 'login', redirectAfter: { page: 'movie', movieId } });
      return;
    }
    if (reviewText.trim().length < 5) {
      showToast('Please write at least 5 characters for your review.', 'error');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await api.submitFeedback({ movieId, rating, review: reviewText.trim() });
      setFeedbackList((prev) => {
        const filtered = prev.filter((f) => f.feedbackId !== res.feedback.feedbackId);
        return [res.feedback, ...filtered];
      });
      setReviewText('');
      showToast(res.updated ? 'Your review has been updated.' : 'Thank you for your review!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="h-80 rounded-2xl bg-[#111622] animate-pulse" />
        <div className="h-40 rounded-xl bg-[#111622] animate-pulse" />
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center space-y-4">
        <h2 className="text-2xl font-bold text-white">{error || 'Movie not found'}</h2>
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
      {/* Movie Header Banner */}
      <section className="relative overflow-hidden border-b border-white/[0.08]">
        {movie.bannerUrl && isSafeImageSrc(movie.bannerUrl) ? (
          <img
            src={movie.bannerUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        ) : movie.posterUrl && isSafeImageSrc(movie.posterUrl) ? (
          <img
            src={movie.posterUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-25 blur-sm scale-105"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1B1220] via-[#0B101D] to-[#080B12]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080B12] via-[#080B12]/75 to-[#080B12]/40" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 pb-12">
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="mb-6 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Movies
          </button>

          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] lg:grid-cols-[280px_1fr] gap-8 items-start">
            <div className="rounded-xl overflow-hidden border border-white/10 shadow-2xl max-w-[280px]">
              <MoviePoster
                title={movie.title}
                genre={movie.genre}
                language={movie.language}
                posterUrl={movie.posterUrl}
              />
            </div>

            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-medium tracking-wider text-rose-400">
                  {movie.status === 'upcoming' ? 'Upcoming Release' : 'Now Showing'} · {movie.format}
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight leading-tight">
                  {movie.title}
                </h1>
                {movie.tagline && (
                  <p className="text-base text-slate-300 italic">{movie.tagline}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-300 tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold">
                  <Star className="h-4 w-4 fill-amber-400" />
                  {movie.rating.toFixed(1)}/10
                </span>
                {averageUserRating !== null && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-200">
                      Audience {averageUserRating.toFixed(1)}/5 ({feedbackList.length})
                    </span>
                  </>
                )}
                <span className="text-slate-600">·</span>
                <span>{movie.genre}</span>
                <span className="text-slate-600">·</span>
                <span>{movie.language}</span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {formatDuration(movie.duration)}
                </span>
                <span className="text-slate-600">·</span>
                <span>{movie.certificate}</span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {formatDateFull(movie.releaseDate)}
                </span>
              </div>

              <p className="text-base text-slate-200 leading-relaxed max-w-3xl">
                {movie.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/[0.08] max-w-2xl text-sm">
                <div>
                  <span className="block text-xs text-slate-400 mb-1">Director</span>
                  <span className="text-white font-medium">{movie.director}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-400 mb-1">Cast</span>
                  <span className="text-white font-medium">{movie.cast.join(', ') || 'TBA'}</span>
                </div>
              </div>

              {shows.length > 0 && (
                <div className="pt-2">
                  <a
                    href="#showtimes"
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-6 py-3 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] transition-all"
                  >
                    <Ticket className="h-4 w-4" />
                    Book Tickets
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 space-y-16">
        {/* Showtimes & Cinemas */}
        <section id="showtimes" className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Show Timings & Cinemas
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Select a date, cinema, and time to pick your seats
              </p>
            </div>

            {cinemas.length > 0 && shows.length > 0 && (
              <select
                value={selectedCinemaId}
                onChange={(e) => setSelectedCinemaId(e.target.value)}
                aria-label="Filter by cinema"
                className="rounded-lg border border-white/10 bg-[#111622] px-3.5 py-2 text-sm text-slate-200 focus:border-rose-500 focus:outline-none self-start"
              >
                <option value="all">All Cinemas</option>
                {cinemas.map((c) => (
                  <option key={c.cinemaId} value={c.cinemaId}>
                    {c.cinemaName}
                  </option>
                ))}
              </select>
            )}
          </div>

          {shows.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-10 text-center space-y-2">
              <h3 className="text-lg font-semibold text-white">
                {movie.status === 'upcoming' ? 'Bookings Open Soon' : 'No shows scheduled'}
              </h3>
              <p className="text-sm text-slate-400">
                {movie.status === 'upcoming'
                  ? `Set to premiere on ${formatDateFull(movie.releaseDate)}. Check back once showtimes are published.`
                  : 'There are currently no active screenings for this film.'}
              </p>
            </div>
          ) : (
            <>
              {/* Date selector */}
              <div className="flex flex-wrap items-center gap-2">
                {availableDates.map((d) => {
                  const active = selectedDate === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDate(d)}
                      className={`rounded-lg px-4 py-2.5 text-sm font-medium transition-all tabular-nums whitespace-nowrap shrink-0 border ${
                        active
                          ? 'border-rose-500 bg-[#E11D48] text-white'
                          : 'border-white/10 bg-[#111622] text-slate-300 hover:text-white hover:border-white/20'
                      }`}
                    >
                      {formatDateShort(d)}
                    </button>
                  );
                })}
              </div>

              {filteredShowsByCinema.length === 0 ? (
                <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-8 text-center text-sm text-slate-400">
                  No shows available for the selected date and cinema.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredShowsByCinema.map(({ cinema, shows: cinemaShows }) => (
                    <div
                      key={cinema.cinemaId}
                      className="rounded-xl border border-white/[0.08] bg-[#111622] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                    >
                      <div className="space-y-1">
                        <h3 className="font-display text-lg font-semibold text-white">
                          {cinema.cinemaName}
                        </h3>
                        <p className="flex items-center gap-1.5 text-sm text-slate-400">
                          <MapPin className="h-4 w-4 text-rose-400 shrink-0" />
                          {cinema.location}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        {cinemaShows.map((s) => (
                          <button
                            key={s.showId}
                            type="button"
                            onClick={() => navigate({ page: 'book', showId: s.showId })}
                            className="group rounded-lg border border-emerald-500/35 bg-[#0D1A18] px-4 py-2.5 text-left hover:border-rose-500 hover:bg-[#1E1118] transition-colors min-w-[132px]"
                          >
                            <span className="block text-sm font-semibold text-white tabular-nums group-hover:text-rose-200">
                              {s.showTime}
                            </span>
                            <span className="block text-xs text-slate-400 mt-0.5 tabular-nums">
                              Scr {s.screenNumber} · From {formatCurrency(s.ticketPrice)}
                            </span>
                            <span className="block text-[11px] text-emerald-400 mt-0.5 tabular-nums">
                              {s.availableCount ?? 0} seats open
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* Customer Reviews & Feedback */}
        <section className="pt-10 border-t border-white/[0.08] grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-10">
          <div className="space-y-6">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Audience Reviews
                </h2>
                <p className="mt-1 text-sm text-slate-400 tabular-nums">
                  {feedbackList.length === 0
                    ? 'Be the first viewer to review this film'
                    : `${feedbackList.length} ${feedbackList.length === 1 ? 'review' : 'reviews'} · Average ${averageUserRating?.toFixed(1)} / 5`}
                </p>
              </div>
            </div>

            {feedbackList.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-8 text-center text-sm text-slate-400">
                No audience reviews yet. Share your thoughts after watching.
              </div>
            ) : (
              <div className="space-y-4">
                {feedbackList.map((item) => (
                  <article
                    key={item.feedbackId}
                    className="rounded-xl border border-white/[0.08] bg-[#111622] p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {item.userName}
                          {user && item.userId === user.userId && (
                            <span className="ml-2 text-xs font-normal text-rose-400">(Your review)</span>
                          )}
                        </p>
                        <p className="text-xs text-slate-400 tabular-nums">{formatDateTime(item.createdAt)}</p>
                      </div>
                      <div className="flex items-center gap-0.5 text-amber-400 shrink-0" aria-label={`${item.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`h-4 w-4 ${idx < item.rating ? 'fill-amber-400' : 'text-slate-600'}`}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">{item.review}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Submit feedback panel */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111622] p-6 self-start space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-rose-400" />
              <h3 className="font-display text-lg font-semibold text-white">Rate & Review</h3>
            </div>

            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div>
                <span className="block text-xs text-slate-400 mb-2">Your Rating</span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      onClick={() => setRating(starVal)}
                      className="p-1.5 rounded-md hover:bg-white/5 transition-colors"
                      aria-label={`Rate ${starVal} stars`}
                    >
                      <Star
                        className={`h-6 w-6 transition-colors ${
                          starVal <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-medium text-slate-200 tabular-nums">{rating}/5</span>
                </div>
              </div>

              <div>
                <label htmlFor="review-text" className="block text-xs text-slate-400 mb-1.5">
                  Your Review
                </label>
                <textarea
                  id="review-text"
                  rows={4}
                  maxLength={800}
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="What stood out about the story, performances, or sound design?"
                  className="w-full rounded-lg border border-white/10 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none resize-none"
                />
                <p className="mt-1 text-right text-[11px] text-slate-500 tabular-nums">{reviewText.length}/800</p>
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] py-2.5 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] disabled:opacity-60 transition-all"
              >
                {isAuthenticated
                  ? submittingReview
                    ? 'Submitting...'
                    : 'Submit Review'
                  : 'Sign In to Review'}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
