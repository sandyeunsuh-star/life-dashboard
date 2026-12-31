export const GOOD_THING_CATEGORIES = [
  "Surprise",
  "Kindness",
  "Win",
  "Synchronicity",
  "Little Joy",
] as const;

export type GoodThingCategory = (typeof GOOD_THING_CATEGORIES)[number];