"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n/context";
import type { Dictionary } from "@/lib/i18n/dictionaries";

type FlatNamespace = {
  [K in keyof Dictionary]: Dictionary[K] extends Record<string, infer V>
    ? V extends string
      ? K
      : never
    : never;
}[keyof Dictionary];

type Path = {
  [K in FlatNamespace]: `${K & string}.${keyof Dictionary[K] & string}`;
}[FlatNamespace];

function resolve(t: Dictionary, path: string): string {
  const [ns, key] = path.split(".");
  const group = (t as unknown as Record<string, Record<string, string>>)[ns];
  return group?.[key] ?? path;
}

/** Affiche une clé de dictionnaire depuis un Server Component parent. */
export function T({
  k,
  as: Tag = "span",
  className,
  children,
}: {
  k: Path;
  as?: "span" | "p" | "h1" | "h2" | "label";
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Tag className={className}>
      {resolve(t, k)}
      {children}
    </Tag>
  );
}
