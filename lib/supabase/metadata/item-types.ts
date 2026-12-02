import { DEFAULT_ITEM_TYPES } from "./constants";
import { logSupabaseError } from "../errors";

const CUSTOM_TYPES_STORAGE_PREFIX = "creative_room_custom_types:";
export const CUSTOM_TYPES_UPDATED_EVENT = "creative-room:custom-types-updated";

export function getItemTypeOptions(...sources: string[][]): string[] {
  const types = new Map<string, string>();
  const add = (value: string) => {
    const trimmed = value.trim();
    if (trimmed && !types.has(trimmed.toLocaleLowerCase())) {
      types.set(trimmed.toLocaleLowerCase(), trimmed);
    }
  };

  DEFAULT_ITEM_TYPES.forEach(add);
  sources.flat().forEach(add);

  const defaults = DEFAULT_ITEM_TYPES.map(
    (type) => types.get(type.toLocaleLowerCase()) ?? type,
  );
  const defaultKeys = new Set(
    DEFAULT_ITEM_TYPES.map((type) => type.toLocaleLowerCase()),
  );
  const customTypes = Array.from(types.entries())
    .filter(([key]) => !defaultKeys.has(key))
    .map(([, type]) => type)
    .sort((a, b) => a.localeCompare(b));

  return [...defaults, ...customTypes];
}

function customTypesStorageKey(userId: string): string {
  return `${CUSTOM_TYPES_STORAGE_PREFIX}${userId}`;
}

export function readUserCustomItemTypes(userId: string): string[] {
  try {
    const stored = window.localStorage.getItem(customTypesStorageKey(userId));
    if (!stored) {
      return [];
    }

    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch (error) {
    logSupabaseError("readUserCustomItemTypes", error);
    return [];
  }
}

export function saveUserCustomItemType(
  userId: string,
  value: string,
  existingCustomTypes: string[],
): string {
  const options = getItemTypeOptions([...existingCustomTypes, value]);
  const canonicalValue =
    options.find(
      (type) => type.toLocaleLowerCase() === value.trim().toLocaleLowerCase(),
    ) ?? value.trim();
  const customTypes = options.filter(
    (type) =>
      !DEFAULT_ITEM_TYPES.some(
        (defaultType) =>
          defaultType.toLocaleLowerCase() === type.toLocaleLowerCase(),
      ),
  );

  try {
    window.localStorage.setItem(
      customTypesStorageKey(userId),
      JSON.stringify(customTypes),
    );
  } catch (error) {
    logSupabaseError("saveUserCustomItemType", error);
    throw error;
  }
  window.dispatchEvent(new Event(CUSTOM_TYPES_UPDATED_EVENT));

  return canonicalValue;
}
