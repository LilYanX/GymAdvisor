/** Retire une numérotation / puce en tête de ligne (« 1. », « 2) », « - », …). */
export function stripLeadingNumbering(line: string): string {
  return line.replace(/^\s*(?:\d+[\.\)\-:]\s*|[•\-–*]\s+)/, "").trim();
}

export function normalizeCueLines(raw: string): string[] {
  return raw
    .split("\n")
    .map((line) => stripLeadingNumbering(line.trim()))
    .filter(Boolean);
}

export function normalizeCueList(cues: string[]): string[] {
  return cues.map((cue) => stripLeadingNumbering(cue)).filter(Boolean);
}

export type VigilanceCategoryKey =
  | "equipment"
  | "targetMuscles"
  | "secondaryMuscles"
  | "other";

export type VigilanceCategory = {
  key: VigilanceCategoryKey;
  label: string;
  value: string;
};

const VIGILANCE_PATTERNS: Array<{
  key: Exclude<VigilanceCategoryKey, "other">;
  labelFr: string;
  labelEn: string;
  match: RegExp;
}> = [
  {
    key: "equipment",
    labelFr: "Équipement",
    labelEn: "Equipment",
    match: /^(équipement|equipement|equipment)\s*:\s*(.+)$/i,
  },
  {
    key: "targetMuscles",
    labelFr: "Muscles cibles",
    labelEn: "Target muscles",
    match: /^(muscles?\s*cibles?|target\s*muscles?|primary)\s*:\s*(.+)$/i,
  },
  {
    key: "secondaryMuscles",
    labelFr: "Secondaires",
    labelEn: "Secondary",
    match: /^(secondaires?|secondary|secondary\s*muscles?)\s*:\s*(.+)$/i,
  },
];

/**
 * Parse `vigilance_points` (souvent « Équipement : …\nMuscles cibles : … »)
 * en sections catégorisées.
 */
export function parseVigilanceCategories(
  text: string | null | undefined,
  locale: "fr" | "en" = "fr",
): VigilanceCategory[] {
  if (!text?.trim()) return [];

  const categories: VigilanceCategory[] = [];
  const otherLines: string[] = [];

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

    let matched = false;
    for (const pattern of VIGILANCE_PATTERNS) {
      const hit = line.match(pattern.match);
      if (!hit) continue;
      categories.push({
        key: pattern.key,
        label: locale === "en" ? pattern.labelEn : pattern.labelFr,
        value: hit[2].trim(),
      });
      matched = true;
      break;
    }
    if (!matched) otherLines.push(line);
  }

  if (otherLines.length > 0) {
    categories.push({
      key: "other",
      label: locale === "en" ? "Notes" : "Notes",
      value: otherLines.join("\n"),
    });
  }

  return categories;
}
