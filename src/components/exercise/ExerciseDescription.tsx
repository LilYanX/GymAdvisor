import {
  normalizeCueList,
  parseVigilanceCategories,
} from "@/lib/exercise-description";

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
  const cleanCues = normalizeCueList(cues ?? []);
  const shownCues =
    maxCues != null ? cleanCues.slice(0, maxCues) : cleanCues;
  const categories = parseVigilanceCategories(vigilancePoints, locale);

  if (shownCues.length === 0 && categories.length === 0) return null;

  return (
    <div className={`space-y-4 ${className}`}>
      {categories.length > 0 ? (
        <dl className="space-y-2 text-sm text-ga-muted">
          {categories.map((category) => (
            <div key={`${category.key}-${category.label}`}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ga-fg/80">
                {category.label}
              </dt>
              <dd className="mt-0.5 whitespace-pre-line">{category.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {shownCues.length > 0 ? (
        <ul className={`list-none space-y-1.5 ${cuesClassName}`}>
          {shownCues.map((cue) => (
            <li key={cue} className="flex gap-2">
              <span
                className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ga-muted"
                aria-hidden
              />
              <span>{cue}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
