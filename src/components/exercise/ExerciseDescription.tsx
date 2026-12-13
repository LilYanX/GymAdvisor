import { buildDescriptionSections } from "@/lib/exercise-description";

type Props = {
  cues?: string[] | null;
  vigilancePoints?: string | null;
  locale?: "fr" | "en";
  maxCues?: number;
  className?: string;
  cuesClassName?: string;
};

export function ExerciseDescription({
  cues,
  vigilancePoints,
  locale = "fr",
  maxCues,
  className = "",
  cuesClassName = "text-sm text-ga-muted",
}: Props) {
  let limitedCues = cues ?? null;
  if (maxCues != null && limitedCues) {
    limitedCues = limitedCues.slice(0, maxCues);
  }

  const sections = buildDescriptionSections(
    limitedCues,
    vigilancePoints,
    locale,
  );

  if (sections.length === 0) return null;

  return (
    <div className={`space-y-3 ${className}`}>
      {sections.map((section, index) => (
        <div key={`${section.title ?? "body"}-${index}`}>
          {section.title ? (
            <p className="text-xs font-semibold uppercase tracking-wide text-ga-fg/80">
              {section.title}
            </p>
          ) : null}
          {section.body.length > 0 ? (
            <div
              className={`${section.title ? "mt-0.5" : ""} space-y-1.5 ${cuesClassName}`}
            >
              {section.body.map((line, lineIndex) => (
                <p key={`${index}-${lineIndex}`}>{line}</p>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
