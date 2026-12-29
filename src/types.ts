export type UserRole = 'customer' | 'admin';

export interface UserProfile {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  createdAt: string;
}

export type MovieStatus = 'showing' | 'upcoming';

export interface Movie {
  movieId: string;
  title: string;
  tagline: string;
  description: string;
  genre: string;
  language: string;
  duration: number; // minutes
  posterUrl: string;
  bannerUrl?: string;
  rating: number; // baseline editorial / IMDb-style rating
  releaseDate: string; // YYYY-MM-DD
  status: MovieStatus;
  cast: string[];
  director: string;
  popularity: number;
  certificate: string;
  format: string;
  averageUserRating?: number | null;
  reviewCount?: number;
}

export interface Cinema {
  cinemaId: string;
  cinemaName: string;
  location: string;
  totalScreens: number;
  amenities: string[];
}

export interface SeatConfiguration {
  regularPrice: number;
  premiumPrice: number;
  reclinerPrice: number;
  rows: number;
  cols: number;
}

export interface Show {
  showId: string;
  movieId: string;
  cinemaId: string;
  screenNumber: number;
  showDate: string; // YYYY-MM-DD
  showTime: string; // e.g., "07:30 PM"
  seatConfiguration: SeatConfiguration;
  ticketPrice: number; // base regular price
  cinemaName?: string;
  cinemaLocation?: string;
  movieTitle?: string;
  availableCount?: number;
  totalCount?: number;
}

export type SeatCategory = 'Regular' | 'Premium' | 'Recliner';
export type SeatStatus = 'available' | 'booked' | 'unavailable';

export interface Seat {
  seatId: string;
  showId: string;
  seatNumber: string; // e.g., "A1"
  row: string;
  col: number;
  category: SeatCategory;
  price: number;
  status: SeatStatus;
}

export interface BookingSeatDetail {
  seatNumber: string;
  category: SeatCategory;
  price: number;
}

export type BookingStatus = 'Confirmed' | 'Cancelled';
export type PaymentStatus = 'Paid' | 'Refunded';

export interface Booking {
  bookingId: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  showId: string;
  movieId: string;
  movieTitle: string;
  moviePosterUrl: string;
  cinemaId: string;
  cinemaName: string;
  cinemaLocation: string;
  screenNumber: number;
  showDate: string;
  showTime: string;
  selectedSeats: string[];
  seatDetails: BookingSeatDetail[];
  subtotal: number;
  convenienceFee: number;
  totalAmount: number;
  bookingDate: string;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  transactionRef: string;
  cancelledAt?: string;
  cancellationReason?: string;
  canCancel?: boolean;
}

export interface Feedback {
  feedbackId: string;
  userId: string;
  userName: string;
  movieId: string;
  movieTitle: string;
  rating: number; // 1-5
  review: string;
  createdAt: string;
}

export interface AdminStats {
  totalMovies: number;
  showingMovies: number;
  upcomingMovies: number;
  totalCinemas: number;
  totalShows: number;
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  totalCustomers: number;
  totalRevenue: number;
  refundedAmount: number;
  totalFeedback: number;
  averageRating: number;
  revenueByMovie: { movieTitle: string; revenue: number; tickets: number }[];
  recentBookings: Booking[];
}

export interface AdminBootstrapStatus {
  adminExists: boolean;
  envPasscodeConfigured: boolean;
}
