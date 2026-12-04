import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { syncAthleteCurrentWeek } from "@/lib/athlete-week-sync";
import type { Athlete, Profile } from "@/lib/supabase/models";

/** Une auth / profil par requête RSC (layout + page + loaders). */
export const getAuthProfile = cache(async (): Promise<{
  profile: Profile;
} | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;
  return { profile };
});

export async function requireCoach(): Promise<{
  profile: Profile;
}> {
  const session = await getAuthProfile();
  if (!session) redirect("/login");
  if (session.profile.role !== "coach") redirect("/app");
  return session;
}

export async function requireAthlete(): Promise<{
  profile: Profile;
  athlete: Athlete | null;
}> {
  const session = await getAuthProfile();
  if (!session) redirect("/login");
  if (session.profile.role === "coach") redirect("/");

  const supabase = await createClient();
  const { data: athlete } = await supabase
    .from("athletes")
    .select("*")
    .eq("profile_id", session.profile.id)
    .maybeSingle();

  if (!athlete) {
    return { profile: session.profile, athlete: null };
  }

  const synced = await syncAthleteCurrentWeek(athlete as Athlete);
  return { profile: session.profile, athlete: synced };
}
