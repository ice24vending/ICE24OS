"use client";

import { useCallback, useLayoutEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/** Compose quick changes while Next commits the URL; keep unrelated navigation context. */
export function useFilterQuery(pathname: string) {
  const params = useSearchParams();
  const router = useRouter();
  const source = params.toString();
  const pending = useRef<{ source: string; query: string } | null>(null);
  useLayoutEffect(() => {
    // A committed URL (including browser Back) starts a fresh editing session.
    pending.current = null;
  }, [source]);
  return useCallback(
    (values: Record<string, string>, remove?: readonly string[]) => {
      const next = new URLSearchParams(
        pending.current?.source === source ? pending.current.query : source,
      );
      // Presentation does not change the result set or the current page.
      const reset =
        remove ??
        (Object.keys(values).every((key) => key === "vista") ? [] : ["cursor", "volverA"]);
      for (const key of reset) next.delete(key);
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      const query = next.toString();
      pending.current = { source, query };
      router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
    },
    [pathname, router, source],
  );
}
