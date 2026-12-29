import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  Booking,
  Cinema,
  Feedback,
  Movie,
  Seat,
  SeatCategory,
  SeatConfiguration,
  Show,
  UserRole,
} from '../src/types.ts';

export interface StoredUser {
  userId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phone: string;
  createdAt: string;
}

export interface PasswordResetRecord {
  email: string;
  codeHash: string;
  expiresAt: number;
  used: boolean;
}

export interface CineBookDatabase {
  users: StoredUser[];
  movies: Movie[];
  cinemas: Cinema[];
  shows: Show[];
  seats: Seat[];
  bookings: Booking[];
  feedback: Feedback[];
  passwordResets: PasswordResetRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'cinebook-db.json');

export const ROW_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
export const DEFAULT_COLS = 12;
export const CONVENIENCE_FEE_PER_TICKET = 30;

function formatDateOffset(daysFromToday: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function generateSeatsForShow(
  showId: string,
  config: SeatConfiguration,
  preBookedSeats: string[] = [],
  unavailableSeats: string[] = []
): Seat[] {
  const rowCount = Math.min(Math.max(config.rows || 8, 4), 10);
  const colCount = Math.min(Math.max(config.cols || 12, 6), 14);
  const preBookedSet = new Set(preBookedSeats);
  const unavailableSet = new Set(unavailableSeats);
  const seats: Seat[] = [];

  for (let r = 0; r < rowCount; r++) {
    const rowLabel = ROW_LABELS[r] || String.fromCharCode(65 + r);
    let category: SeatCategory = 'Regular';
    let price = config.regularPrice;

    if (r >= rowCount - 2) {
      category = 'Recliner';
      price = config.reclinerPrice;
    } else if (r >= Math.floor(rowCount * 0.375)) {
      category = 'Premium';
      price = config.premiumPrice;
    }

    for (let c = 1; c <= colCount; c++) {
      const seatNumber = `${rowLabel}${c}`;
      let status: Seat['status'] = 'available';
      if (unavailableSet.has(seatNumber)) {
        status = 'unavailable';
      } else if (preBookedSet.has(seatNumber)) {
        status = 'booked';
      }
      seats.push({
        seatId: `${showId}_${seatNumber}`,
        showId,
        seatNumber,
        row: rowLabel,
        col: c,
        category,
        price,
        status,
      });
    }
  }
  return seats;
}

function buildSeedDatabase(): CineBookDatabase {
  const movies: Movie[] = [
    {
      movieId: 'mov_eclipse_protocol',
      title: 'Eclipse Protocol',
      tagline: 'When the sky goes dark, only the signal remains.',
      description:
        'At a remote high-altitude observatory during a rare total solar eclipse, astrophysicist Dr. Maya Sen intercepts a repeating telemetry burst originating from inside Earth’s own shadow. Forced to race an approaching blackout and a skeptical global command, her crew must decode the warning before totality ends.',
      genre: 'Sci-Fi',
      language: 'English',
      duration: 148,
      posterUrl: '/src/assets/images/poster_eclipse_protocol_1798548801580.jpg',
      bannerUrl: '/src/assets/images/hero_eclipse_banner_1798548800576.jpg',
      rating: 8.9,
      releaseDate: formatDateOffset(-10),
      status: 'showing',
      cast: ['Meera Nair', 'Daniel Brooks', 'Kenji Takahashi', 'Hannah Lindholm'],
      director: 'Vikramaditya Rao',
      popularity: 98,
      certificate: 'UA 13+',
      format: 'IMAX 2D / Dolby Atmos',
    },
    {
      movieId: 'mov_crimson_horizon',
      title: 'Crimson Horizon',
      tagline: 'Two hundred miles of coast. Zero room for error.',
      description:
        'A retired diplomatic courier takes one last night-time drive along a storm-lashed coastal highway to deliver an encrypted archive across the border. Pursued by mercenaries who know every bend of the cliffside road, trust becomes the rarest currency on the asphalt.',
      genre: 'Action',
      language: 'English',
      duration: 132,
      posterUrl: '/src/assets/images/poster_crimson_horizon_1798548802043.jpg',
      rating: 8.4,
      releaseDate: formatDateOffset(-6),
      status: 'showing',
      cast: ['Rohan Kulkarni', 'Claire Moreau', 'Marcus Vance', 'Tariq Hassan'],
      director: 'Elena Rostova',
      popularity: 92,
      certificate: 'UA 16+',
      format: '4DX / 2D',
    },
    {
      movieId: 'mov_velvet_nocturne',
      title: 'Velvet Nocturne',
      tagline: 'Every last show leaves a witness in the rain.',
      description:
        'In 1958, a projectionist at an art-deco jazz house discovers an unlabelled reel spliced between the midnight double feature. The footage implicates the city’s most celebrated saxophonist in a vanished detective’s case—drawing him into a rain-drenched labyrinth of velvet booths and quiet betrayals.',
      genre: 'Thriller',
      language: 'English',
      duration: 118,
      posterUrl: '/src/assets/images/poster_velvet_nocturne_1798548802751.jpg',
      rating: 8.6,
      releaseDate: formatDateOffset(-14),
      status: 'showing',
      cast: ['Julian Mercer', 'Ananya Deshmukh', 'Victor Halvorsen', 'Sofia Conti'],
      director: 'Tomasz Kowalski',
      popularity: 88,
      certificate: 'A',
      format: '2D / Laser Projection',
    },
    {
      movieId: 'mov_glass_meridian',
      title: 'Glass Meridian',
      tagline: 'The beacon still turns for a ship that never arrived.',
      description:
        'Two estranged siblings return to their late father’s offshore lighthouse during an autumn gale to decommission the historic Fresnel lens. Trapped by rising swells for forty-eight hours, they uncover maritime logs that rewrite thirty years of family silence.',
      genre: 'Drama',
      language: 'English',
      duration: 126,
      posterUrl: '/src/assets/images/poster_glass_meridian_1798548801420.jpg',
      rating: 8.1,
      releaseDate: formatDateOffset(-4),
      status: 'showing',
      cast: ['Nora Gallagher', 'Dev Patel', 'Owen Reid', 'Lina Svensson'],
      director: 'Arundhati Menon',
      popularity: 82,
      certificate: 'U',
      format: '2D / Dolby Atmos',
    },
    {
      movieId: 'mov_solstice_choir',
      title: 'Solstice Choir',
      tagline: 'Above the snowline, the mountain remembers every voice.',
      description:
        'An acoustic engineer and a mountaineering historian ascend a remote Himalayan ridge to record the mysterious harmonic winds vibrating inside a century-old brass pavilion. What begins as an archival expedition unfolds into a sweeping story of memory, devotion, and sound.',
      genre: 'Adventure',
      language: 'Hindi',
      duration: 142,
      posterUrl: '/src/assets/images/poster_solstice_choir_1798548800941.jpg',
      rating: 8.7,
      releaseDate: formatDateOffset(-2),
      status: 'showing',
      cast: ['Siddharth Verma', 'Kriti Malhotra', 'Tenzin Dorje', 'Farhan Qureshi'],
      director: 'Kabir Joshi',
      popularity: 95,
      certificate: 'U',
      format: 'IMAX 2D / 2D',
    },
    {
      movieId: 'mov_amber_signal',
      title: 'Amber Signal',
      tagline: 'Midnight frequencies never lie.',
      description:
        'A night-shift radio archivist in Pune begins receiving short-wave weather broadcasts from a coastal station dismantled twenty years earlier. Piecing together the timestamps leads her toward a quiet conspiracy buried in municipal tape vaults.',
      genre: 'Mystery',
      language: 'Hindi',
      duration: 114,
      posterUrl: '',
      rating: 7.9,
      releaseDate: formatDateOffset(-8),
      status: 'showing',
      cast: ['Radhika Apte', 'Nikhil Bhosale', 'Priya Sharma', 'Harish Iyer'],
      director: 'Sameer Gokhale',
      popularity: 76,
      certificate: 'UA 13+',
      format: '2D',
    },
    {
      movieId: 'mov_northbound_19',
      title: 'Northbound 19',
      tagline: 'One overnight sleeper. Nineteen untold departures.',
      description:
        'Set aboard the final monsoon run of a historic narrow-gauge night train through the Sahyadri hills, a retiring ticket collector helps four reluctant passengers confront the destinations they have spent a decade avoiding.',
      genre: 'Drama',
      language: 'Marathi',
      duration: 128,
      posterUrl: '',
      rating: 8.3,
      releaseDate: formatDateOffset(12),
      status: 'upcoming',
      cast: ['Amey Wagh', 'Mukta Barve', 'Subodh Bhave', 'Chinmayee Sumeet'],
      director: 'Prasad Kulkarni',
      popularity: 79,
      certificate: 'U',
      format: '2D / Dolby 7.1',
    },
    {
      movieId: 'mov_silent_harbour',
      title: 'Silent Harbour',
      tagline: 'Fog hides the fleet. Daylight keeps the secret.',
      description:
        'When a decommissioned cargo vessel drifts unmanned into Mumbai’s outer anchorage, marine inspector Arjun Naik boards alone to find the ship’s logbook intact—except for three missing days erased from every instrument on deck.',
      genre: 'Thriller',
      language: 'Hindi',
      duration: 135,
      posterUrl: '',
      rating: 8.2,
      releaseDate: formatDateOffset(21),
      status: 'upcoming',
      cast: ['Adarsh Gourav', 'Sobhita Dhulipala', 'Vijay Varma', 'Zoya Hussain'],
      director: 'Neeraj Ghaywan',
      popularity: 85,
      certificate: 'UA 16+',
      format: 'IMAX 2D / Dolby Atmos',
    },
  ];

  const cinemas: Cinema[] = [
    {
      cinemaId: 'cin_grand_imax',
      cinemaName: 'CineBook Grand IMAX',
      location: 'Downtown Plaza, MG Road',
      totalScreens: 6,
      amenities: ['IMAX Laser', 'Dolby Atmos', 'Recliner Lounges', 'Valet Parking'],
    },
    {
      cinemaId: 'cin_royale_multiplex',
      cinemaName: 'CineBook Royale Multiplex',
      location: 'Westgate Mall, Koregaon Park',
      totalScreens: 4,
      amenities: ['4K Projection', 'Gourmet Concessions', 'Wheelchair Access'],
    },
    {
      cinemaId: 'cin_lumiere_screens',
      cinemaName: 'CineBook Lumière Screens',
      location: 'Riverfront District, Baner',
      totalScreens: 5,
      amenities: ['Dolby 7.1', 'Boutique Seating', 'Art House Lounge'],
    },
  ];

  const shows: Show[] = [];
  const seats: Seat[] = [];

  const today = formatDateOffset(0);
  const tomorrow = formatDateOffset(1);
  const day2 = formatDateOffset(2);
  const day3 = formatDateOffset(3);

  const scheduleDefs: Array<{
    showId: string;
    movieId: string;
    cinemaId: string;
    screenNumber: number;
    showDate: string;
    showTime: string;
    regularPrice: number;
    premiumPrice: number;
    reclinerPrice: number;
    booked: string[];
    unavailable: string[];
  }> = [
    // Eclipse Protocol
    { showId: 'shw_ep_1', movieId: 'mov_eclipse_protocol', cinemaId: 'cin_grand_imax', screenNumber: 1, showDate: today, showTime: '06:30 PM', regularPrice: 240, premiumPrice: 360, reclinerPrice: 540, booked: ['D5', 'D6', 'E6', 'E7', 'G4', 'G5'], unavailable: ['A1', 'A12'] },
    { showId: 'shw_ep_2', movieId: 'mov_eclipse_protocol', cinemaId: 'cin_grand_imax', screenNumber: 1, showDate: today, showTime: '09:45 PM', regularPrice: 240, premiumPrice: 360, reclinerPrice: 540, booked: ['E5', 'E6', 'F5', 'F6'], unavailable: ['A1', 'A12'] },
    { showId: 'shw_ep_3', movieId: 'mov_eclipse_protocol', cinemaId: 'cin_royale_multiplex', screenNumber: 2, showDate: today, showTime: '07:15 PM', regularPrice: 220, premiumPrice: 340, reclinerPrice: 500, booked: ['C4', 'C5', 'H6', 'H7'], unavailable: ['B12'] },
    { showId: 'shw_ep_4', movieId: 'mov_eclipse_protocol', cinemaId: 'cin_grand_imax', screenNumber: 1, showDate: tomorrow, showTime: '04:00 PM', regularPrice: 220, premiumPrice: 340, reclinerPrice: 520, booked: ['D6', 'D7'], unavailable: ['A1', 'A12'] },
    { showId: 'shw_ep_5', movieId: 'mov_eclipse_protocol', cinemaId: 'cin_lumiere_screens', screenNumber: 3, showDate: day2, showTime: '08:00 PM', regularPrice: 220, premiumPrice: 320, reclinerPrice: 480, booked: ['F4', 'F5'], unavailable: ['A1'] },

    // Crimson Horizon
    { showId: 'shw_ch_1', movieId: 'mov_crimson_horizon', cinemaId: 'cin_grand_imax', screenNumber: 2, showDate: today, showTime: '05:45 PM', regularPrice: 220, premiumPrice: 340, reclinerPrice: 520, booked: ['D4', 'D5', 'E4', 'E5', 'H3', 'H4'], unavailable: ['A6', 'A7'] },
    { showId: 'shw_ch_2', movieId: 'mov_crimson_horizon', cinemaId: 'cin_royale_multiplex', screenNumber: 1, showDate: today, showTime: '09:00 PM', regularPrice: 200, premiumPrice: 320, reclinerPrice: 480, booked: ['E8', 'E9'], unavailable: ['A1'] },
    { showId: 'shw_ch_3', movieId: 'mov_crimson_horizon', cinemaId: 'cin_lumiere_screens', screenNumber: 2, showDate: tomorrow, showTime: '06:15 PM', regularPrice: 210, premiumPrice: 320, reclinerPrice: 490, booked: ['C6', 'C7'], unavailable: ['B1'] },

    // Velvet Nocturne
    { showId: 'shw_vn_1', movieId: 'mov_velvet_nocturne', cinemaId: 'cin_lumiere_screens', screenNumber: 1, showDate: today, showTime: '07:00 PM', regularPrice: 210, premiumPrice: 330, reclinerPrice: 500, booked: ['E6', 'E7', 'G7', 'G8'], unavailable: ['A1', 'A2'] },
    { showId: 'shw_vn_2', movieId: 'mov_velvet_nocturne', cinemaId: 'cin_grand_imax', screenNumber: 4, showDate: tomorrow, showTime: '08:30 PM', regularPrice: 220, premiumPrice: 340, reclinerPrice: 520, booked: ['D3', 'D4'], unavailable: ['A12'] },
    { showId: 'shw_vn_3', movieId: 'mov_velvet_nocturne', cinemaId: 'cin_lumiere_screens', screenNumber: 1, showDate: day3, showTime: '09:15 PM', regularPrice: 200, premiumPrice: 320, reclinerPrice: 480, booked: ['F6'], unavailable: ['A1'] },

    // Glass Meridian
    { showId: 'shw_gm_1', movieId: 'mov_glass_meridian', cinemaId: 'cin_royale_multiplex', screenNumber: 3, showDate: today, showTime: '04:30 PM', regularPrice: 190, premiumPrice: 290, reclinerPrice: 440, booked: ['D7', 'D8'], unavailable: ['A1', 'A12'] },
    { showId: 'shw_gm_2', movieId: 'mov_glass_meridian', cinemaId: 'cin_lumiere_screens', screenNumber: 4, showDate: tomorrow, showTime: '05:00 PM', regularPrice: 200, premiumPrice: 300, reclinerPrice: 460, booked: ['E5', 'E6'], unavailable: ['A1'] },

    // Solstice Choir
    { showId: 'shw_sc_1', movieId: 'mov_solstice_choir', cinemaId: 'cin_grand_imax', screenNumber: 3, showDate: today, showTime: '06:00 PM', regularPrice: 230, premiumPrice: 350, reclinerPrice: 520, booked: ['D5', 'D6', 'D7', 'G5', 'G6', 'H5', 'H6'], unavailable: ['A12'] },
    { showId: 'shw_sc_2', movieId: 'mov_solstice_choir', cinemaId: 'cin_royale_multiplex', screenNumber: 4, showDate: tomorrow, showTime: '07:45 PM', regularPrice: 220, premiumPrice: 330, reclinerPrice: 490, booked: ['F4', 'F5', 'F6'], unavailable: ['A1'] },
    { showId: 'shw_sc_3', movieId: 'mov_solstice_choir', cinemaId: 'cin_lumiere_screens', screenNumber: 2, showDate: day2, showTime: '06:30 PM', regularPrice: 220, premiumPrice: 340, reclinerPrice: 510, booked: ['E3', 'E4'], unavailable: ['B12'] },

    // Amber Signal
    { showId: 'shw_as_1', movieId: 'mov_amber_signal', cinemaId: 'cin_lumiere_screens', screenNumber: 5, showDate: today, showTime: '08:15 PM', regularPrice: 180, premiumPrice: 280, reclinerPrice: 420, booked: ['D5', 'D6'], unavailable: ['A1'] },
    { showId: 'shw_as_2', movieId: 'mov_amber_signal', cinemaId: 'cin_royale_multiplex', screenNumber: 2, showDate: tomorrow, showTime: '03:45 PM', regularPrice: 180, premiumPrice: 270, reclinerPrice: 410, booked: ['C3', 'C4'], unavailable: ['A12'] },
  ];

  for (const def of scheduleDefs) {
    const config: SeatConfiguration = {
      regularPrice: def.regularPrice,
      premiumPrice: def.premiumPrice,
      reclinerPrice: def.reclinerPrice,
      rows: 8,
      cols: DEFAULT_COLS,
    };
    shows.push({
      showId: def.showId,
      movieId: def.movieId,
      cinemaId: def.cinemaId,
      screenNumber: def.screenNumber,
      showDate: def.showDate,
      showTime: def.showTime,
      seatConfiguration: config,
      ticketPrice: def.regularPrice,
    });
    seats.push(...generateSeatsForShow(def.showId, config, def.booked, def.unavailable));
  }

  const feedback: Feedback[] = [
    {
      feedbackId: 'fb_seed_1',
      userId: 'seed_reviewer_1',
      userName: 'Riya Deshpande',
      movieId: 'mov_eclipse_protocol',
      movieTitle: 'Eclipse Protocol',
      rating: 5,
      review: 'Sublime IMAX sound design and genuine scientific tension. The observatory sequence during totality gave me chills.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString(),
    },
    {
      feedbackId: 'fb_seed_2',
      userId: 'seed_reviewer_2',
      userName: 'Arjun Malhotra',
      movieId: 'mov_eclipse_protocol',
      movieTitle: 'Eclipse Protocol',
      rating: 4,
      review: 'Smart pacing and breathtaking cinematography. Slightly slow middle act, yet the final twenty minutes are unforgettable.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
    },
    {
      feedbackId: 'fb_seed_3',
      userId: 'seed_reviewer_3',
      userName: 'Sneha Joshi',
      movieId: 'mov_solstice_choir',
      movieTitle: 'Solstice Choir',
      rating: 5,
      review: 'The Himalayan vistas and acoustic score are extraordinary on the big screen. Easily one of the finest dramas this year.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    },
    {
      feedbackId: 'fb_seed_4',
      userId: 'seed_reviewer_4',
      userName: 'Karan Mehta',
      movieId: 'mov_crimson_horizon',
      movieTitle: 'Crimson Horizon',
      rating: 4,
      review: 'Taut coastal chase sequences shot with real practical stunts. Worth catching in a Dolby Atmos hall.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    },
    {
      feedbackId: 'fb_seed_5',
      userId: 'seed_reviewer_5',
      userName: 'Neha Kulkarni',
      movieId: 'mov_velvet_nocturne',
      movieTitle: 'Velvet Nocturne',
      rating: 5,
      review: 'Rain-soaked noir perfection. Warm jazz score paired with sharp mystery writing.',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    },
  ];

  return {
    users: [],
    movies,
    cinemas,
    shows,
    seats,
    bookings: [],
    feedback,
    passwordResets: [],
  };
}

function ensureDbFile(): CineBookDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seed = buildSeedDatabase();
    writeDbAtomic(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as CineBookDatabase;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      movies: Array.isArray(parsed.movies) ? parsed.movies : [],
      cinemas: Array.isArray(parsed.cinemas) ? parsed.cinemas : [],
      shows: Array.isArray(parsed.shows) ? parsed.shows : [],
      seats: Array.isArray(parsed.seats) ? parsed.seats : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      passwordResets: Array.isArray(parsed.passwordResets) ? parsed.passwordResets : [],
    };
  } catch {
    const seed = buildSeedDatabase();
    writeDbAtomic(seed);
    return seed;
  }
}

function writeDbAtomic(data: CineBookDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = path.resolve(DATA_DIR, `.cinebook-db.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

let inMemoryDb: CineBookDatabase = ensureDbFile();
let transactionChain: Promise<unknown> = Promise.resolve();

export function readDb(): CineBookDatabase {
  return inMemoryDb;
}

/**
 * Serializes all mutating database operations through an async mutex lock
 * and persists atomically to disk via temp-file rename.
 * Guarantees two concurrent booking requests can never double-book the same seat.
 */
export function runTransaction<T>(mutator: (db: CineBookDatabase) => T | Promise<T>): Promise<T> {
  const next = transactionChain.then(async () => {
    const result = await mutator(inMemoryDb);
    writeDbAtomic(inMemoryDb);
    return result;
  });
  transactionChain = next.catch(() => undefined);
  return next;
}

export function generateBookingId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `CB-${datePart}-${suffix}`;
}
