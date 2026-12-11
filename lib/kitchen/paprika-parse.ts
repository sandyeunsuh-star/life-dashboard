import { gunzipSync, unzipSync } from "fflate";

import type { UpsertKitchenRecipeInput } from "@/lib/supabase/types/kitchen";

type PaprikaRecipeJson = {
  uid?: string;
  name?: string;
  ingredients?: string;
  directions?: string;
  categories?: string[] | string;
  category?: string;
  prep_time?: string;
  cook_time?: string;
  total_time?: string;
  source?: string;
  source_url?: string;
  image_url?: string;
  photo_url?: string;
  photo?: string;
};

function categoryList(raw: PaprikaRecipeJson): string[] {
  if (Array.isArray(raw.categories)) {
    return raw.categories.filter((c) => typeof c === "string").map((c) => c.trim()).filter(Boolean);
  }
  if (typeof raw.categories === "string" && raw.categories.trim()) {
    return raw.categories.split(/[,|]/).map((c) => c.trim()).filter(Boolean);
  }
  if (typeof raw.category === "string" && raw.category.trim()) {
    return raw.category.split(/[,|]/).map((c) => c.trim()).filter(Boolean);
  }
  return [];
}

function mapPaprikaJson(raw: PaprikaRecipeJson): UpsertKitchenRecipeInput | null {
  const title = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!title) return null;
  return {
    paprika_uid: typeof raw.uid === "string" ? raw.uid : null,
    title,
    categories: categoryList(raw),
    ingredients_text: typeof raw.ingredients === "string" ? raw.ingredients : null,
    directions_text: typeof raw.directions === "string" ? raw.directions : null,
    prep_time: raw.prep_time?.trim() || null,
    cook_time: raw.cook_time?.trim() || raw.total_time?.trim() || null,
    source_url: raw.source_url?.trim() || raw.source?.trim() || null,
    photo_url: raw.image_url?.trim() || raw.photo_url?.trim() || raw.photo?.trim() || null,
    is_spotlight: true,
  };
}

/** Parse a single `.paprikarecipe` blob (often gzipped JSON). */
export function parsePaprikaRecipeBytes(bytes: Uint8Array): UpsertKitchenRecipeInput | null {
  let jsonText: string;
  try {
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      jsonText = new TextDecoder().decode(gunzipSync(bytes));
    } else {
      jsonText = new TextDecoder().decode(bytes);
    }
  } catch {
    return null;
  }
  try {
    const parsed = JSON.parse(jsonText) as PaprikaRecipeJson;
    return mapPaprikaJson(parsed);
  } catch {
    return null;
  }
}

/** Parse a `.paprikarecipes` export (zip of `.paprikarecipe` entries). */
export async function parsePaprikaRecipesFile(file: File): Promise<UpsertKitchenRecipeInput[]> {
  const buffer = await file.arrayBuffer();
  const unzipped = unzipSync(new Uint8Array(buffer));
  const recipes: UpsertKitchenRecipeInput[] = [];
  for (const [, data] of Object.entries(unzipped)) {
    const parsed = parsePaprikaRecipeBytes(data);
    if (parsed) recipes.push(parsed);
  }
  return recipes;
}

export function pantryMatchKeywords(
  pantryNames: string[],
  ingredientsText: string | null | undefined,
): string[] {
  const haystack = (ingredientsText ?? "").toLowerCase();
  if (!haystack.trim()) return [];
  return pantryNames.filter((name) => {
    const needle = name.trim().toLowerCase();
    if (needle.length < 2) return false;
    return haystack.includes(needle);
  });
}