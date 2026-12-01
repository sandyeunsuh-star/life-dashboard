export const LIBRARY_BOOK_STATUSES = ["reading", "tbr", "read"] as const;

export type LibraryBookStatus = (typeof LIBRARY_BOOK_STATUSES)[number];

export type LibraryBook = {
  id: string;
  user_id: string;
  title: string;
  author: string | null;
  status: LibraryBookStatus;
  cover_url: string | null;
  reward_points: number;
  points_awarded: boolean;
  finished_year: number | null;
  finished_date: string | null;
  rating: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type LibrarySnapshot = {
  books: LibraryBook[];
};

export type SaveLibraryBookInput = {
  id?: string;
  title: string;
  author: string;
  status: LibraryBookStatus;
  cover_url: string | null;
  reward_points: number;
  finished_year: number | null;
  finished_date: string | null;
  rating: number | null;
  notes: string;
};

export type SaveLibraryBookResult = {
  book: LibraryBook;
  pointsChanged: boolean;
};
