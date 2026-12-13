"use client";

import { signOut } from "@/lib/actions/auth";
import { useI18n } from "@/lib/i18n/context";

export function LogoutButton({ className = "" }: { className?: string }) {
  const { t } = useI18n();

  return (
    <form action={signOut}>
      <button type="submit" className={className}>
        {t.common.logout}
      </button>
    </form>
  );
}
