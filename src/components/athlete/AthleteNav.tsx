"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCalendar, IconHome, IconUser } from "@/components/icons";
import { useI18n } from "@/lib/i18n/context";

export function AthleteNav() {
  const pathname = usePathname();
  const { t } = useI18n();

  const ITEMS = [
    { href: "/app", label: t.nav.home, icon: IconHome },
    { href: "/app/programme", label: t.nav.program, icon: IconCalendar },
    { href: "/app/moi", label: t.athleteUi.profile, icon: IconUser },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ga-border bg-ga-panel pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex h-14 w-full max-w-2xl">
        {ITEMS.map((item) => {
          const active =
            item.href === "/app"
              ? pathname === "/app"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? "text-ga-lime" : "text-ga-muted"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
