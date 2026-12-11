import type { Locale } from "@/lib/i18n/types";
import type { MuscleGroup, SessionType, TargetUnit } from "@/lib/supabase/models";

type DifficultyLevel = "basique" | "intermediaire" | "avance";
type ExerciseKind = "renfo" | "cardio";
type IntensityKind =
  | "allure"
  | "vitesse"
  | "watts"
  | "pct_vma"
  | "zone_fc"
  | "cadence";
type BlockType = "classic" | "emom" | "amrap" | "fortime" | "intervals";

export type Dictionary = {
  common: {
    all: string;
    save: string;
    cancel: string;
    close: string;
    search: string;
    loading: string;
    logout: string;
    language: string;
    appearance: string;
    optional: string;
    unsavedChanges: string;
  };
  nav: {
    dashboard: string;
    athletes: string;
    editor: string;
    library: string;
    payments: string;
    profile: string;
    home: string;
    program: string;
  };
  editor: {
    program: string;
    subprogram: string;
    publishWeek: string;
    saveDraft: string;
    library: string;
    searchExercise: string;
    week: string;
    addDay: string;
    publishedStatus: string;
    draftStatus: string;
    weekMissing: string;
    saving: string;
    publishing: string;
  };
  athlete: {
    week: string;
    program: string;
    profile: string;
  };
  labels: {
    targetUnits: Record<TargetUnit, string>;
    muscleGroups: Record<MuscleGroup, string>;
    difficultyLevels: Record<DifficultyLevel, string>;
    exerciseKinds: Record<ExerciseKind, string>;
    intensityKinds: Record<IntensityKind, string>;
    blockTypes: Record<BlockType, string>;
    sessionTypes: Record<SessionType, string>;
    weekdays: readonly [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    weekdayShort: readonly [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
  };
};

const fr: Dictionary = {
  common: {
    all: "Tous",
    save: "Enregistrer",
    cancel: "Annuler",
    close: "Fermer",
    search: "Rechercher",
    loading: "Chargement…",
    logout: "Se déconnecter",
    language: "Langue",
    appearance: "Apparence",
    optional: "Optionnel",
    unsavedChanges: "Modifications non enregistrées",
  },
  nav: {
    dashboard: "Tableau de bord",
    athletes: "Sportifs",
    editor: "Éditeur de programme",
    library: "Bibliothèque",
    payments: "Paiements",
    profile: "Mon profil",
    home: "Accueil",
    program: "Programme",
  },
  editor: {
    program: "Programme",
    subprogram: "Sous-programme",
    publishWeek: "Publier la semaine",
    saveDraft: "Enregistrer le brouillon",
    library: "Bibliothèque",
    searchExercise: "Rechercher un exercice",
    week: "Semaine",
    addDay: "Ajouter un jour",
    publishedStatus: "Publiée · visible sportif",
    draftStatus: "Brouillon enregistré · non visible sportif",
    weekMissing: "Cette semaine n’existe pas encore.",
    saving: "Enregistrement…",
    publishing: "Publication…",
  },
  athlete: {
    week: "Semaine",
    program: "Programme",
    profile: "Profil",
  },
  labels: {
    targetUnits: {
      reps: "Reps",
      meters: "Mètres",
      seconds: "Secondes",
      minutes: "Minutes",
      respirations: "Respirations",
      calories: "Calories",
      kilometers: "Kilomètres",
    },
    muscleGroups: {
      jambe: "Jambe",
      push: "Push",
      pull: "Pull",
      core: "Core",
      cardio: "Cardio / Ergo",
      mobilite: "Mobilité",
      balistique: "Balistique",
      pliometrie: "Pliométrie",
      etirement: "Étirement",
      objectif: "Objectif",
    },
    difficultyLevels: {
      basique: "Basique",
      intermediaire: "Intermédiaire",
      avance: "Avancé",
    },
    exerciseKinds: {
      renfo: "Renfo",
      cardio: "Cardio",
    },
    intensityKinds: {
      allure: "Allure",
      vitesse: "Vitesse",
      watts: "Watts",
      pct_vma: "% VMA",
      zone_fc: "Zone FC",
      cadence: "Cadence",
    },
    blockTypes: {
      classic: "Classique / Superset",
      emom: "EMOM",
      amrap: "AMRAP",
      fortime: "For Time",
      intervals: "Intervalles",
    },
    sessionTypes: {
      workout: "Séance",
      rest: "Repos",
      optional: "Optionnel",
    },
    weekdays: [
      "Lundi",
      "Mardi",
      "Mercredi",
      "Jeudi",
      "Vendredi",
      "Samedi",
      "Dimanche",
    ],
    weekdayShort: ["L", "M", "M", "J", "V", "S", "D"],
  },
};

const en: Dictionary = {
  common: {
    all: "All",
    save: "Save",
    cancel: "Cancel",
    close: "Close",
    search: "Search",
    loading: "Loading…",
    logout: "Sign out",
    language: "Language",
    appearance: "Appearance",
    optional: "Optional",
    unsavedChanges: "Unsaved changes",
  },
  nav: {
    dashboard: "Dashboard",
    athletes: "Athletes",
    editor: "Program editor",
    library: "Library",
    payments: "Payments",
    profile: "My profile",
    home: "Home",
    program: "Program",
  },
  editor: {
    program: "Program",
    subprogram: "Sub-program",
    publishWeek: "Publish week",
    saveDraft: "Save draft",
    library: "Library",
    searchExercise: "Search an exercise",
    week: "Week",
    addDay: "Add a day",
    publishedStatus: "Published · visible to athlete",
    draftStatus: "Draft saved · not visible to athlete",
    weekMissing: "This week does not exist yet.",
    saving: "Saving…",
    publishing: "Publishing…",
  },
  athlete: {
    week: "Week",
    program: "Program",
    profile: "Profile",
  },
  labels: {
    targetUnits: {
      reps: "Reps",
      meters: "Meters",
      seconds: "Seconds",
      minutes: "Minutes",
      respirations: "Breaths",
      calories: "Calories",
      kilometers: "Kilometers",
    },
    muscleGroups: {
      jambe: "Legs",
      push: "Push",
      pull: "Pull",
      core: "Core",
      cardio: "Cardio / Ergo",
      mobilite: "Mobility",
      balistique: "Ballistic",
      pliometrie: "Plyometrics",
      etirement: "Stretching",
      objectif: "Goal",
    },
    difficultyLevels: {
      basique: "Basic",
      intermediaire: "Intermediate",
      avance: "Advanced",
    },
    exerciseKinds: {
      renfo: "Strength",
      cardio: "Cardio",
    },
    intensityKinds: {
      allure: "Pace",
      vitesse: "Speed",
      watts: "Watts",
      pct_vma: "% MAS",
      zone_fc: "HR zone",
      cadence: "Cadence",
    },
    blockTypes: {
      classic: "Classic / Superset",
      emom: "EMOM",
      amrap: "AMRAP",
      fortime: "For Time",
      intervals: "Intervals",
    },
    sessionTypes: {
      workout: "Workout",
      rest: "Rest",
      optional: "Optional",
    },
    weekdays: [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ],
    weekdayShort: ["M", "T", "W", "T", "F", "S", "S"],
  },
};

export const dictionaries: Record<Locale, Dictionary> = { fr, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? dictionaries.fr;
}
