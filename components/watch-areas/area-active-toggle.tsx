"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setWatchAreaActiveAction } from "@/lib/watch-areas/actions";

export function AreaActiveToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = () => {
    const data = new FormData();
    data.set("id", id);
    data.set("active", String(!active));

    startTransition(async () => {
      const result = await setWatchAreaActiveAction(data);
      if (result.status === "error") {
        setError(result.message);
        return;
      }
      setError(null);
      router.refresh();
    });
  };

  return (
    <span className="area-toggle">
      <button type="button" onClick={toggle} disabled={pending}>
        {pending ? "Saving…" : active ? "Deactivate" : "Activate"}
      </button>
      {error ? (
        <span className="area-toggle-error" role="status">
          {error}
        </span>
      ) : null}
    </span>
  );
}
