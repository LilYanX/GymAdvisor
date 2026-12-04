import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Exercise } from "@/lib/supabase/models";

/** Bibliothèque exercices partagée (une fetch par requête RSC). */
export const getExerciseLibrary = cache(async (): Promise<Exercise[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("exercises").select("*").order("name");
  return (data ?? []) as Exercise[];
});
