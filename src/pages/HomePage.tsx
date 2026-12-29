import { Calendar, ChevronRight, MapPin, Search, SlidersHorizontal, Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MoviePoster } from '../components/MoviePoster';
import type { AppRoute } from '../components/Navbar';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatDateShort, formatDuration, isSafeImageSrc } from '../lib/format';
import type { Cinema, Movie } from '../types';

interface HomePageProps {
  navigate: (route: AppRoute) => void;
  focusSection?: 'cinemas';
}

export function HomePage({ navigate, focusSection }: HomePageProps) {
  const { showToast } = useToast();
  const cinemasRef = useRef<HTMLElement | null>(null);

  const [movies, setMovies] = useState<Movie[]>([]);
  const [cinemas, setCinemas] = useState<(Cinema & { activeShows: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState('all');
  const [language, setLanguage] = useState('all');
  const [sort, setSort] = useState('popularity');
  const [statusTab, setStatusTab] = useState<'all' | 'showing' | 'upcoming'>('all');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([api.getMovies(), api.getCinemas()])
      .then(([moviesRes, cinemasRes]) => {
        if (!active) return;
        setMovies(moviesRes.movies);
        setCinemas(cinemasRes.cinemas);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to load catalog.';
        setError(msg);
        showToast(msg, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  useEffect(() => {
    if (focusSection === 'cinemas' && cinemasRef.current) {
      cinemasRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusSection, loading]);

  const genres = useMemo(() => ['all', ...Array.from(new Set(movies.map((m) => m.genre))).sort()], [movies]);
  const languages = useMemo(() => ['all', ...Array.from(new Set(movies.map((m) => m.language))).sort()], [movies]);

  const featuredMovie = useMemo(() => {
    return movies.find((m) => m.bannerUrl && isSafeImageSrc(m.bannerUrl)) || movies[0] || null;
  }, [movies]);

  const filteredMovies = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = movies.filter((m) => {
      if (statusTab !== 'all' && m.status !== statusTab) return false;
      if (genre !== 'all' && m.genre !== genre) return false;
      if (language !== 'all' && m.language !== language) return false;
      if (q) {
        const hit =
          m.title.toLowerCase().includes(q) ||
          m.genre.toLowerCase().includes(q) ||
          m.language.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q) ||
          m.cast.some((c) => c.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    if (sort === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    if (sort === 'release') return [...list].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
    if (sort === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    return [...list].sort((a, b) => b.popularity - a.popularity);
  }, [movies, search, genre, language, statusTab, sort]);

  const hasActiveFilters = search.trim() !== '' || genre !== 'all' || language !== 'all' || statusTab !== 'all';
  const showingMovies = filteredMovies.filter((m) => m.status === 'showing');
  const upcomingMovies = filteredMovies.filter((m) => m.status === 'upcoming');

  const clearFilters = () => {
    setSearch('');
    setGenre('all');
    setLanguage('all');
    setSort('popularity');
    setStatusTab('all');
  };

  return (
    <div className="min-h-screen bg-[#080B12]">
      {/* Featured Movie Hero Banner */}
      {featuredMovie && !loading ? (
        <section className="relative overflow-hidden border-b border-white/[0.06]">
          <div className="relative min-h-[460px] lg:min-h-[540px] flex items-end">
            {featuredMovie.bannerUrl && isSafeImageSrc(featuredMovie.bannerUrl) ? (
              <img
                src={featuredMovie.bannerUrl}
                alt={featuredMovie.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#1B1220] via-[#0B0F1A] to-[#080B12]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#080B12] via-[#080B12]/65 to-[#080B12]/25" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#080B12]/95 via-[#080B12]/55 to-transparent" />

            <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pb-12 pt-24">
              <div className="max-w-2xl space-y-4">
                <p className="text-xs font-medium tracking-wider text-rose-400">
                  Featured Premiere · {featuredMovie.format}
                </p>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08]">
                  {featuredMovie.title}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-300 tabular-nums">
                  <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                    <Star className="h-4 w-4 fill-amber-400" />
                    {featuredMovie.rating.toFixed(1)}/10
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{featuredMovie.genre}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{featuredMovie.language}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{formatDuration(featuredMovie.duration)}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{featuredMovie.certificate}</span>
                </div>
                <p className="text-base text-slate-300 leading-relaxed max-w-xl">
                  {featuredMovie.tagline || featuredMovie.description}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'movie', movieId: featuredMovie.movieId })}
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#BE123C] px-6 py-3 text-sm font-semibold text-white hover:from-[#F43F5E] hover:to-[#E11D48] transition-all whitespace-nowrap shrink-0"
                  >
                    Book Tickets
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'movie', movieId: featuredMovie.movieId })}
                    className="rounded-lg border border-white/15 bg-white/[0.05] px-5 py-3 text-sm font-medium text-white hover:bg-white/[0.1] transition-colors whitespace-nowrap shrink-0"
                  >
                    Movie Details
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : loading ? (
        <div className="h-[440px] w-full bg-[#0D121D] animate-pulse border-b border-white/[0.06]" />
      ) : null}

      {/* Search & Filter Toolbar */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
          {/* Interactive status segmented control */}
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#111622] p-1 border border-white/[0.06] self-start">
            {(
              [
                { id: 'all', label: 'All Movies' },
                { id: 'showing', label: 'Now Showing' },
                { id: 'upcoming', label: 'Upcoming' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusTab === tab.id
                    ? 'bg-[#E11D48] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 flex-1 lg:justify-end">
            {/* Search input */}
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, genre, cast, director..."
                className="w-full rounded-lg border border-white/10 bg-[#111622] pl-9 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                aria-label="Search movies"
              />
            </div>

            <div className="flex items-center gap-2 text-slate-400">
              <SlidersHorizontal className="h-4 w-4 hidden sm:block" />
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                aria-label="Filter by genre"
                className="rounded-lg border border-white/10 bg-[#111622] px-3 py-2 text-sm text-slate-200 focus:border-rose-500 focus:outline-none"
              >
                {genres.map((g) => (
                  <option key={g} value={g}>
                    {g === 'all' ? 'All Genres' : g}
                  </option>
                ))}
              </select>

              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label="Filter by language"
                className="rounded-lg border border-white/10 bg-[#111622] px-3 py-2 text-sm text-slate-200 focus:border-rose-500 focus:outline-none"
              >
                {languages.map((l) => (
                  <option key={l} value={l}>
                    {l === 'all' ? 'All Languages' : l}
                  </option>
                ))}
              </select>

              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort movies"
                className="rounded-lg border border-white/10 bg-[#111622] px-3 py-2 text-sm text-slate-200 focus:border-rose-500 focus:outline-none"
              >
                <option value="popularity">Sort: Popular</option>
                <option value="rating">Sort: Rating</option>
                <option value="release">Sort: Release Date</option>
                <option value="title">Sort: A–Z</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Content */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-20 space-y-16">
        {error ? (
          <div className="rounded-xl border border-rose-500/30 bg-[#1A1015] p-8 text-center">
            <p className="text-rose-300 font-medium">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-[#E11D48] px-4 py-2 text-sm font-medium text-white hover:bg-[#F43F5E]"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-3">
                <div className="aspect-[3/4] rounded-xl bg-[#111622] animate-pulse" />
                <div className="h-5 w-2/3 rounded bg-[#111622] animate-pulse" />
                <div className="h-4 w-1/2 rounded bg-[#111622] animate-pulse" />
              </div>
            ))}
          </div>
        ) : filteredMovies.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#111622]/60 p-12 text-center space-y-3">
            <h2 className="text-xl font-semibold text-white">No movies match your filters</h2>
            <p className="text-sm text-slate-400">
              Try adjusting your search query, genre, or language filter.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/5"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Currently Showing */}
            {showingMovies.length > 0 && (
              <section className="space-y-6">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                      Now Showing
                    </h2>
                    <p className="mt-1 text-sm text-slate-400 tabular-nums">
                      {showingMovies.length} {showingMovies.length === 1 ? 'film' : 'films'} playing across CineBook screens
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {showingMovies.map((movie) => (
                    <MovieCard key={movie.movieId} movie={movie} navigate={navigate} />
                  ))}
                </div>
              </section>
            )}

            {/* Upcoming Movies */}
            {upcomingMovies.length > 0 && (
              <section className="space-y-6">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                      Upcoming Releases
                    </h2>
                    <p className="mt-1 text-sm text-slate-400">
                      Preview upcoming premieres arriving soon at CineBook venues
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {upcomingMovies.map((movie) => (
                    <MovieCard key={movie.movieId} movie={movie} navigate={navigate} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* Cinemas Section */}
        {cinemas.length > 0 && (
          <section ref={cinemasRef} id="cinemas" className="pt-8 border-t border-white/[0.08] space-y-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                CineBook Venues
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Choose your nearest multiplex for laser projection, Dolby Atmos, and recliner comfort
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {cinemas.map((cinema) => (
                <article
                  key={cinema.cinemaId}
                  className="rounded-xl border border-white/[0.08] bg-[#111622] p-6 flex flex-col justify-between gap-4 hover:border-white/20 transition-colors"
                >
                  <div className="space-y-2">
                    <h3 className="font-display text-lg font-semibold text-white">{cinema.cinemaName}</h3>
                    <p className="flex items-start gap-2 text-sm text-slate-400">
                      <MapPin className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{cinema.location}</span>
                    </p>
                  </div>
                  <div className="space-y-2 pt-3 border-t border-white/[0.06] text-xs text-slate-300 tabular-nums">
                    <p>
                      {cinema.totalScreens} Screens
                      <span className="mx-2 text-slate-600">·</span>
                      {cinema.activeShows} Scheduled Shows
                    </p>
                    <p className="text-slate-400">{cinema.amenities.join(' · ')}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function MovieCard({ movie, navigate }: { movie: Movie; navigate: (r: AppRoute) => void }) {
  const isUpcoming = movie.status === 'upcoming';
  return (
    <article
      onClick={() => navigate({ page: 'movie', movieId: movie.movieId })}
      className="group flex flex-col rounded-xl border border-white/[0.08] bg-[#111622] overflow-hidden hover:border-rose-500/40 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
    >
      <div className="relative overflow-hidden">
        <MoviePoster
          title={movie.title}
          genre={movie.genre}
          language={movie.language}
          posterUrl={movie.posterUrl}
        />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#111622] via-[#111622]/40 to-transparent pointer-events-none" />
      </div>

      <div className="flex flex-1 flex-col p-4 gap-3">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
            <span className="text-slate-400 truncate">
              {movie.genre} · {movie.language}
            </span>
            <span className="inline-flex items-center gap-1 text-amber-400 font-semibold shrink-0">
              <Star className="h-3.5 w-3.5 fill-amber-400" />
              {movie.rating.toFixed(1)}
            </span>
          </div>

          <h3 className="font-display text-lg font-semibold text-white leading-snug group-hover:text-rose-300 transition-colors line-clamp-1">
            {movie.title}
          </h3>

          <p className="text-xs text-slate-400 flex items-center gap-1.5 tabular-nums">
            <Calendar className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            {isUpcoming ? `Releases ${formatDateShort(movie.releaseDate)}` : formatDuration(movie.duration)}
            <span className="text-slate-600">·</span>
            <span>{movie.certificate}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate({ page: 'movie', movieId: movie.movieId });
          }}
          className={`w-full rounded-lg py-2.5 px-4 text-sm font-semibold transition-all whitespace-nowrap ${
            isUpcoming
              ? 'border border-white/15 bg-white/[0.04] text-slate-100 hover:bg-white/[0.08]'
              : 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white hover:from-[#F43F5E] hover:to-[#E11D48]'
          }`}
        >
          {isUpcoming ? 'View Details' : 'Book Now'}
        </button>
      </div>
    </article>
  );
}
