"use client";

import { useCallback, useEffect, useState } from "react";

import { logSupabaseError } from "@/lib/supabase/errors";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { listUserItemMetadataRecords } from "@/lib/supabase/queries/items";
import { parseItemMetadata } from "@/lib/supabase/metadata/schema";
import {
  CUSTOM_TYPES_UPDATED_EVENT,
  getItemTypeOptions,
  readUserCustomItemTypes,
  saveUserCustomItemType,
} from "@/lib/supabase/metadata/item-types";

export function useGlobalItemTypes() {
  const [userId, setUserId] = useState<string | null>(null);
  const [savedTypes, setSavedTypes] = useState<string[]>([]);
  const [customTypes, setCustomTypes] = useState<string[]>([]);

  useEffect(() => {
    let active = true;

    async function loadTypes() {
      const supabase = createBrowserClientInstance();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        logSupabaseError("useGlobalItemTypes auth", authError);
        return;
      }
      if (!user || !active) {
        return;
      }

      setUserId(user.id);
      setCustomTypes(readUserCustomItemTypes(user.id));

      const { data, error } = await listUserItemMetadataRecords(supabase);
      if (error) {
        return;
      }
      if (active) {
        setSavedTypes(
          (data ?? [])
            .map((record) => parseItemMetadata(record).type)
            .filter((type): type is string => Boolean(type)),
        );
      }
    }

    void loadTypes();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!userId) {
      return;
    }

    const refreshCustomTypes = () => {
      setCustomTypes(readUserCustomItemTypes(userId));
    };
    window.addEventListener(CUSTOM_TYPES_UPDATED_EVENT, refreshCustomTypes);
    window.addEventListener("storage", refreshCustomTypes);
    return () => {
      window.removeEventListener(CUSTOM_TYPES_UPDATED_EVENT, refreshCustomTypes);
      window.removeEventListener("storage", refreshCustomTypes);
    };
  }, [userId]);

  const addCustomType = useCallback(
    async (value: string): Promise<string> => {
      let activeUserId = userId;
      if (!activeUserId) {
        const supabase = createBrowserClientInstance();
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();
        if (error) {
          logSupabaseError("useGlobalItemTypes add type auth", error);
          throw error;
        }
        if (!user) {
          throw new Error("Sign in to save a custom item type.");
        }
        activeUserId = user.id;
        setUserId(user.id);
      }

      const canonicalValue =
        getItemTypeOptions([...savedTypes, ...customTypes, value]).find(
          (type) =>
            type.toLocaleLowerCase() === value.trim().toLocaleLowerCase(),
        ) ?? value.trim();
      saveUserCustomItemType(
        activeUserId,
        canonicalValue,
        customTypes,
      );
      setCustomTypes(readUserCustomItemTypes(activeUserId));
      return canonicalValue;
    },
    [customTypes, savedTypes, userId],
  );

  return { globalTypes: [...savedTypes, ...customTypes], addCustomType };
}
