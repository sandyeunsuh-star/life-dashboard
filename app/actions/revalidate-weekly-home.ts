"use server";

import { revalidatePath } from "next/cache";

export async function revalidateWeeklyHome() {
  revalidatePath("/weekly");
  revalidatePath("/");
}