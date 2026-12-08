export const WATCH_LIST_STATUSES = [
  "watching",
  "up_next",
  "watched",
  "dropped",
] as const;

export type WatchListStatus = (typeof WATCH_LIST_STATUSES)[number];
export type WatchListMediaType = "tv" | "movie";

export type WatchListItem = {
  id: string;
  user_id: string;
  title: string;
  media_type: WatchListMediaType;
  status: WatchListStatus;
  platform: string | null;
  season_episode: string | null;
  rating: number | null;
  poster_url: string | null;
  poster_path: string | null;
  recommended_by: string | null;
  notes: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WatchListSnapshot = {
  items: WatchListItem[];
};

export type CurrentlyWatchingWatchListItem = Pick<
  WatchListItem,
  "id" | "title" | "media_type" | "platform" | "season_episode" | "poster_url"
>;

export type SaveWatchListItemInput = {
  id?: string;
  title: string;
  media_type: WatchListMediaType;
  status: WatchListStatus;
  platform: string;
  season_episode: string;
  rating: number | null;
  poster_url: string | null;
  poster_path: string | null;
  recommended_by: string;
  notes: string;
};
