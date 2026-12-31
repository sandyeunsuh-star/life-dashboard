export const HIGHLIGHT_TAG_PRESETS = [
  "Creative",
  "Home",
  "Milestones",
  "Little Joys",
] as const;

export type HighlightTagPreset = (typeof HIGHLIGHT_TAG_PRESETS)[number];

export const DEFAULT_REFLECTION_PROMPTS = [
  { id: "surprised", prompt: "What surprised me most?", answer: "" },
  { id: "proudest", prompt: "What am I proudest of finishing?", answer: "" },
  { id: "bottle", prompt: "A moment I want to bottle up", answer: "" },
] as const;

export type HighlightReflectionPrompt = {
  id: string;
  prompt: string;
  answer: string;
};