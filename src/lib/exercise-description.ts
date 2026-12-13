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

export type DescriptionSection = {
  title: string | null;
  body: string[];
};

type SectionPattern = {
  titleFr: string;
  titleEn: string;
  match: RegExp;
};

const SECTION_PATTERNS: SectionPattern[] = [
  {
    titleFr: "Équipement",
    titleEn: "Equipment",
    match: /^(équipement|equipement|equipment)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Muscles cibles",
    titleEn: "Target muscles",
    match: /^(muscles?\s*cibles?|target\s*muscles?)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Muscles principaux",
    titleEn: "Primary muscles",
    match: /^(muscles?\s*principaux?|primary\s*muscles?)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Secondaires",
    titleEn: "Secondary",
    match: /^(secondaires?|secondary(?:\s*muscles?)?)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Objectif",
    titleEn: "Goal",
    match: /^(objectif|goal|purpose)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Installation",
    titleEn: "Setup",
    match: /^(installation|setup|set[\s-]?up)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Exécution",
    titleEn: "Execution",
    match: /^(exécution|execution|mouvement|movement)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Respiration",
    titleEn: "Breathing",
    match: /^(respiration|breathing)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Points clés",
    titleEn: "Key points",
    match: /^(points?\s*clés?|key\s*points?|cues?)\s*:\s*(.*)$/i,
  },
  {
    titleFr: "Progressions",
    titleEn: "Progressions",
    match: /^(progressions?|regressions?)\s*:\s*(.*)$/i,
  },
];

function matchSectionHeader(
  line: string,
  locale: "fr" | "en",
): { title: string; rest: string } | null {
  for (const pattern of SECTION_PATTERNS) {
    const hit = line.match(pattern.match);
    if (!hit) continue;
    return {
      title: locale === "en" ? pattern.titleEn : pattern.titleFr,
      rest: (hit[2] ?? "").trim(),
    };
  }
  return null;
}

/**
 * Transforme consignes + points de vigilance en sections titrées,
 * sans inventer de puces.
 */
export function buildDescriptionSections(
  cues: string[] | null | undefined,
  vigilancePoints: string | null | undefined,
  locale: "fr" | "en" = "fr",
): DescriptionSection[] {
  const lines: string[] = [];

  if (vigilancePoints?.trim()) {
    for (const raw of vigilancePoints.split("\n")) {
      const line = stripLeadingNumbering(raw.trim());
      if (line) lines.push(line);
    }
  }

  for (const cue of normalizeCueList(cues ?? [])) {
    lines.push(cue);
  }

  if (lines.length === 0) return [];

  const sections: DescriptionSection[] = [];
  let current: DescriptionSection = { title: null, body: [] };

  const pushCurrent = () => {
    if (current.title || current.body.length > 0) {
      sections.push(current);
    }
  };

  for (const line of lines) {
    const header = matchSectionHeader(line, locale);
    if (header) {
      pushCurrent();
      current = {
        title: header.title,
        body: header.rest ? [header.rest] : [],
      };
      continue;
    }
    current.body.push(line);
  }

  pushCurrent();
  return sections;
}

