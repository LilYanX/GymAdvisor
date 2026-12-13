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
    edit: string;
    delete: string;
    add: string;
    manage: string;
    open: string;
    back: string;
    confirm: string;
    yes: string;
    no: string;
    name: string;
    email: string;
    phone: string;
    notes: string;
    date: string;
    actions: string;
    status: string;
    goal: string;
    firstName: string;
    lastName: string;
    saving: string;
    saved: string;
    none: string;
    athlete: string;
    session: string;
    exercise: string;
    seeMore: string;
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
  auth: {
    login: string;
    forgotPassword: string;
    forgotPasswordLink: string;
    password: string;
    signIn: string;
    sendLink: string;
    backToLogin: string;
    invalidEmail: string;
    passwordTooShort: string;
    invalidCredentials: string;
    resetLinkInvalid: string;
    resetLinkSent: string;
    terms: string;
    privacy: string;
  };
  cookies: {
    aria: string;
    title: string;
    body: string;
    learnMore: string;
    refuse: string;
    accept: string;
  };
  dashboard: {
    newProgram: string;
    activeAthletes: string;
    upToDate: string;
    lateLogging: string;
    programToPrepare: string;
    myAthletes: string;
    noAthletes: string;
    addAthlete: string;
    lastSession: string;
    week: string;
    remindEmail: string;
    remindWhatsApp: string;
    viewProgram: string;
    athleteSheet: string;
    todoToday: string;
    nothingBlocking: string;
    sheet: string;
    open: string;
  };
  status: {
    late: string;
    paymentPending: string;
    lowFeeling: string;
    done: string;
    rest: string;
    today: string;
    upcoming: string;
    draft: string;
    published: string;
    prepare: string;
    twoLeft: string;
    upToDate: string;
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
    copyExistingWeek: string;
    noOtherWeek: string;
    sourceWeek: string;
    choose: string;
    copying: string;
    copy: string;
    noExerciseFound: string;
    emptyLibrary: string;
    dragHint: string;
    noFreeDay: string;
    copyTo: string;
    deleteDay: string;
    addBlock: string;
    chooseType: string;
    insertSubprogram: string;
    chooseTemplate: string;
    noSubprogram: string;
    sets: string;
    reps: string;
    weightKg: string;
    unit: string;
    intensity: string;
    intensityValue: string;
    tempo: string;
    restSec: string;
    note: string;
    remove: string;
    cues: string;
    hide: string;
    level: string;
  };
  library: {
    newExercise: string;
    group: string;
    type: string;
    difficulty: string;
    videoUrl: string;
    cuesOnePerLine: string;
    vigilancePoints: string;
    addToLibrary: string;
    useInProgram: string;
  };
  payments: {
    title: string;
    general: string;
    history: string;
    settings: string;
    paid: string;
    pending: string;
    blocked: string;
    reactivate: string;
    noAthletes: string;
    noHistory: string;
    access: string;
    month: string;
  };
  athleteUi: {
    week: string;
    program: string;
    profile: string;
    hello: string;
    newProgramAvailable: string;
    sessionsPlanned_one: string;
    sessionsPlanned_other: string;
    nextSession: string;
    noSessionThisWeek: string;
    viewProgram: string;
    todoThisWeek: string;
    noSessionScheduled: string;
    reviewSession: string;
    continueSession: string;
    startSession: string;
    seeVideo: string;
    superset: string;
    myActivities: string;
    addActivity: string;
    accountPending: string;
    accessPaused: string;
    contactCoachPayment: string;
    myInfo: string;
    heightCm: string;
    currentWeight: string;
    saveProfile: string;
    weightTracking: string;
    weightKg: string;
    addWeighIn: string;
    cumulativeLoad: string;
    endOfSession: string;
    finalRpe: string;
    validateFinish: string;
    feltRpe: string;
    comment: string;
    charge: string;
    doneSet: string;
    skipSession: string;
    skipConfirm: string;
    feelingPrompt: string;
    startTime: string;
    startTimeHint: string;
    continue: string;
    block: string;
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
    edit: "Modifier",
    delete: "Supprimer",
    add: "Ajouter",
    manage: "Gérer",
    open: "Ouvrir",
    back: "Retour",
    confirm: "Confirmer",
    yes: "Oui",
    no: "Non",
    name: "Nom",
    email: "E-mail",
    phone: "Téléphone",
    notes: "Notes",
    date: "Date",
    actions: "Actions",
    status: "Statut",
    goal: "Objectif",
    firstName: "Prénom",
    lastName: "Nom",
    saving: "Enregistrement…",
    saved: "Enregistré.",
    none: "Aucun",
    athlete: "Sportif",
    session: "Séance",
    exercise: "Exercice",
    seeMore: "En savoir plus",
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
  auth: {
    login: "Connexion",
    forgotPassword: "Mot de passe oublié",
    forgotPasswordLink: "Mot de passe oublié ?",
    password: "Mot de passe",
    signIn: "Se connecter",
    sendLink: "Envoyer le lien",
    backToLogin: "Retour à la connexion",
    invalidEmail: "Indique une adresse e-mail valide.",
    passwordTooShort: "Le mot de passe doit contenir au moins 6 caractères.",
    invalidCredentials: "E-mail ou mot de passe incorrect.",
    resetLinkInvalid:
      "Le lien de réinitialisation est invalide ou expiré. Refais une demande.",
    resetLinkSent:
      "Si un compte existe avec cet e-mail, tu recevras un lien.",
    terms: "CGU",
    privacy: "Confidentialité",
  },
  cookies: {
    aria: "Consentement cookies",
    title: "Cookies & confidentialité",
    body: "Nous utilisons des cookies essentiels pour la connexion. La mesure d’audience n’est activée qu’avec votre accord.",
    learnMore: "En savoir plus",
    refuse: "Refuser",
    accept: "Accepter",
  },
  dashboard: {
    newProgram: "+ Nouveau programme",
    activeAthletes: "Sportifs actifs",
    upToDate: "Suivis à jour",
    lateLogging: "En retard de saisie",
    programToPrepare: "Programme à préparer",
    myAthletes: "Mes sportifs",
    noAthletes: "Aucun sportif pour l’instant.",
    addAthlete: "Ajouter un sportif",
    lastSession: "Dernière séance",
    week: "Semaine",
    remindEmail: "Relancer par e-mail",
    remindWhatsApp: "Relancer par WhatsApp",
    viewProgram: "Voir le programme",
    athleteSheet: "Fiche sportif",
    todoToday: "À faire aujourd’hui",
    nothingBlocking: "Rien de bloquant pour aujourd’hui.",
    sheet: "Fiche →",
    open: "Ouvrir →",
  },
  status: {
    late: "En retard",
    paymentPending: "Paiement en attente",
    lowFeeling: "Ressenti bas",
    done: "Fait",
    rest: "Repos",
    today: "Aujourd’hui",
    upcoming: "À venir",
    draft: "Brouillon",
    published: "Publiée",
    prepare: "À préparer",
    twoLeft: "2 séances restantes",
    upToDate: "À jour",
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
    copyExistingWeek: "Copier une semaine existante",
    noOtherWeek: "Aucune autre semaine à copier",
    sourceWeek: "Semaine source",
    choose: "Choisir…",
    copying: "Copie…",
    copy: "Copier",
    noExerciseFound: "Aucun exercice trouvé.",
    emptyLibrary: "Aucun exercice dans la bibliothèque.",
    dragHint:
      "Glisser-déposer sur un jour ou cliquer pour ajouter au jour sélectionné",
    noFreeDay: "Aucun jour libre",
    copyTo: "Copier vers…",
    deleteDay: "Supprimer le jour",
    addBlock: "Ajouter un bloc",
    chooseType: "Choisir un type…",
    insertSubprogram: "Insérer un sous-programme",
    chooseTemplate: "Choisir un modèle",
    noSubprogram: "Aucun sous-programme.",
    sets: "Séries",
    reps: "Reps",
    weightKg: "Charge (kg)",
    unit: "Unité",
    intensity: "Intensité",
    intensityValue: "Valeur intensité",
    tempo: "Tempo",
    restSec: "Repos (sec)",
    note: "Note",
    remove: "Retirer",
    cues: "Consignes",
    hide: "Masquer",
    level: "Niveau",
  },
  library: {
    newExercise: "Nouvel exercice",
    group: "Groupe",
    type: "Type",
    difficulty: "Niveau (variante)",
    videoUrl: "URL vidéo / GIF",
    cuesOnePerLine: "Consignes (une par ligne)",
    vigilancePoints: "Points de vigilance",
    addToLibrary: "Ajouter à la bibliothèque",
    useInProgram: "Utiliser dans un programme",
  },
  payments: {
    title: "Paiements",
    general: "Général",
    history: "Historique",
    settings: "Paramètres",
    paid: "Payé",
    pending: "En attente",
    blocked: "Bloqué",
    reactivate: "Réactiver",
    noAthletes: "Aucun sportif.",
    noHistory: "Aucun historique.",
    access: "Accès",
    month: "Mois",
  },
  athleteUi: {
    week: "Semaine",
    program: "Programme",
    profile: "Profil",
    hello: "Bonjour,",
    newProgramAvailable: "Nouveau programme disponible",
    sessionsPlanned_one: "séance programmée cette semaine",
    sessionsPlanned_other: "séances programmées cette semaine",
    nextSession: "Prochaine :",
    noSessionThisWeek: "Aucune séance cette semaine",
    viewProgram: "Voir le programme →",
    todoThisWeek: "À faire cette semaine",
    noSessionScheduled: "Aucune séance programmée cette semaine.",
    reviewSession: "Revoir la séance",
    continueSession: "Continuer la séance",
    startSession: "Commencer la séance",
    seeVideo: "Voir la vidéo",
    superset: "Superset",
    myActivities: "Mes activités",
    addActivity: "Ajouter une activité",
    accountPending: "Compte en attente",
    accessPaused: "Accès en pause",
    contactCoachPayment:
      "Contacte ton coach une fois le paiement effectué pour réactiver ton accès.",
    myInfo: "Mes informations",
    heightCm: "Taille (cm)",
    currentWeight: "Poids actuel",
    saveProfile: "Enregistrer le profil",
    weightTracking: "Suivi du poids",
    weightKg: "Poids (kg)",
    addWeighIn: "Ajouter la pesée",
    cumulativeLoad: "Charges cumulées",
    endOfSession: "Fin de séance",
    finalRpe: "RPE final",
    validateFinish: "Valider et terminer",
    feltRpe: "RPE ressenti",
    comment: "Commentaire",
    charge: "Charge",
    doneSet: "Fait",
    skipSession: "Séance non faite",
    skipConfirm:
      "Marquer cette séance comme non faite ? Elle sortira de « À faire ».",
    feelingPrompt: "Comment tu te sens ?",
    startTime: "Heure de début",
    startTimeHint: "Indique quand tu commences vraiment la séance.",
    continue: "Continuer",
    block: "Bloc",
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
    weekdayShort: ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"],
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
    edit: "Edit",
    delete: "Delete",
    add: "Add",
    manage: "Manage",
    open: "Open",
    back: "Back",
    confirm: "Confirm",
    yes: "Yes",
    no: "No",
    name: "Name",
    email: "Email",
    phone: "Phone",
    notes: "Notes",
    date: "Date",
    actions: "Actions",
    status: "Status",
    goal: "Goal",
    firstName: "First name",
    lastName: "Last name",
    saving: "Saving…",
    saved: "Saved.",
    none: "None",
    athlete: "Athlete",
    session: "Session",
    exercise: "Exercise",
    seeMore: "Learn more",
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
  auth: {
    login: "Sign in",
    forgotPassword: "Forgot password",
    forgotPasswordLink: "Forgot password?",
    password: "Password",
    signIn: "Sign in",
    sendLink: "Send link",
    backToLogin: "Back to sign in",
    invalidEmail: "Enter a valid email address.",
    passwordTooShort: "Password must be at least 6 characters.",
    invalidCredentials: "Incorrect email or password.",
    resetLinkInvalid:
      "The reset link is invalid or expired. Please request a new one.",
    resetLinkSent: "If an account exists for this email, you will receive a link.",
    terms: "Terms",
    privacy: "Privacy",
  },
  cookies: {
    aria: "Cookie consent",
    title: "Cookies & privacy",
    body: "We use essential cookies for sign-in. Analytics are only enabled with your consent.",
    learnMore: "Learn more",
    refuse: "Refuse",
    accept: "Accept",
  },
  dashboard: {
    newProgram: "+ New program",
    activeAthletes: "Active athletes",
    upToDate: "Follow-ups up to date",
    lateLogging: "Late logging",
    programToPrepare: "Program to prepare",
    myAthletes: "My athletes",
    noAthletes: "No athletes yet.",
    addAthlete: "Add an athlete",
    lastSession: "Last session",
    week: "Week",
    remindEmail: "Remind by email",
    remindWhatsApp: "Remind by WhatsApp",
    viewProgram: "View program",
    athleteSheet: "Athlete profile",
    todoToday: "To do today",
    nothingBlocking: "Nothing blocking for today.",
    sheet: "Profile →",
    open: "Open →",
  },
  status: {
    late: "Late",
    paymentPending: "Payment pending",
    lowFeeling: "Low wellness",
    done: "Done",
    rest: "Rest",
    today: "Today",
    upcoming: "Upcoming",
    draft: "Draft",
    published: "Published",
    prepare: "To prepare",
    twoLeft: "2 sessions left",
    upToDate: "Up to date",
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
    copyExistingWeek: "Copy an existing week",
    noOtherWeek: "No other week to copy",
    sourceWeek: "Source week",
    choose: "Choose…",
    copying: "Copying…",
    copy: "Copy",
    noExerciseFound: "No exercise found.",
    emptyLibrary: "No exercises in the library.",
    dragHint: "Drag and drop onto a day, or click to add to the selected day",
    noFreeDay: "No free day",
    copyTo: "Copy to…",
    deleteDay: "Delete day",
    addBlock: "Add a block",
    chooseType: "Choose a type…",
    insertSubprogram: "Insert a sub-program",
    chooseTemplate: "Choose a template",
    noSubprogram: "No sub-program.",
    sets: "Sets",
    reps: "Reps",
    weightKg: "Load (kg)",
    unit: "Unit",
    intensity: "Intensity",
    intensityValue: "Intensity value",
    tempo: "Tempo",
    restSec: "Rest (sec)",
    note: "Note",
    remove: "Remove",
    cues: "Cues",
    hide: "Hide",
    level: "Level",
  },
  library: {
    newExercise: "New exercise",
    group: "Group",
    type: "Type",
    difficulty: "Level (variant)",
    videoUrl: "Video / GIF URL",
    cuesOnePerLine: "Cues (one per line)",
    vigilancePoints: "Key points",
    addToLibrary: "Add to library",
    useInProgram: "Use in a program",
  },
  payments: {
    title: "Payments",
    general: "General",
    history: "History",
    settings: "Settings",
    paid: "Paid",
    pending: "Pending",
    blocked: "Blocked",
    reactivate: "Reactivate",
    noAthletes: "No athletes.",
    noHistory: "No history.",
    access: "Access",
    month: "Month",
  },
  athleteUi: {
    week: "Week",
    program: "Program",
    profile: "Profile",
    hello: "Hello,",
    newProgramAvailable: "New program available",
    sessionsPlanned_one: "session planned this week",
    sessionsPlanned_other: "sessions planned this week",
    nextSession: "Next:",
    noSessionThisWeek: "No session this week",
    viewProgram: "View program →",
    todoThisWeek: "To do this week",
    noSessionScheduled: "No session scheduled this week.",
    reviewSession: "Review session",
    continueSession: "Continue session",
    startSession: "Start session",
    seeVideo: "Watch video",
    superset: "Superset",
    myActivities: "My activities",
    addActivity: "Add an activity",
    accountPending: "Account pending",
    accessPaused: "Access paused",
    contactCoachPayment:
      "Contact your coach once payment is done to reactivate your access.",
    myInfo: "My information",
    heightCm: "Height (cm)",
    currentWeight: "Current weight",
    saveProfile: "Save profile",
    weightTracking: "Weight tracking",
    weightKg: "Weight (kg)",
    addWeighIn: "Add weigh-in",
    cumulativeLoad: "Cumulative load",
    endOfSession: "End of session",
    finalRpe: "Final RPE",
    validateFinish: "Confirm and finish",
    feltRpe: "Felt RPE",
    comment: "Comment",
    charge: "Load",
    doneSet: "Done",
    skipSession: "Session skipped",
    skipConfirm:
      "Mark this session as skipped? It will leave the to-do list.",
    feelingPrompt: "How do you feel?",
    startTime: "Start time",
    startTimeHint: "Tell us when you actually start the session.",
    continue: "Continue",
    block: "Block",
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
    weekdayShort: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  },
};

export const dictionaries: Record<Locale, Dictionary> = { fr, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? dictionaries.fr;
}

export function weekdayName(t: Dictionary, weekday: number): string {
  return t.labels.weekdays[weekday - 1] ?? `${t.common.session} ${weekday}`;
}

export function weekdayShortName(t: Dictionary, weekday: number): string {
  return t.labels.weekdayShort[weekday - 1] ?? "?";
}
