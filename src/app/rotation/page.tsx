"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { RotationOverviewDTO } from "@/application/analyze-rotation.usecase";
import { useAppContext } from "@/components/providers/AppContext";
import { RrgRotationView } from "@/features/rrg/RrgRotationView";

export default function RotationPage() {
  const router = useRouter();
  const { region, horizon, activeTicker, activeSector } = useAppContext();
  const [data, setData] = useState<RotationOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(
      `/api/rrg?region=${region}&horizon=${horizon}&focusTicker=${encodeURIComponent(
        activeTicker
      )}`
    )
      .then((res) => res.json())
      .then((json) => {
        if (active && !json.error) {
          setData(json as RotationOverviewDTO);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [region, horizon, activeTicker]);

  return (
    <RrgRotationView
      data={data}
      loading={loading}
      focusTicker={activeTicker}
      focusSector={activeSector}
      onSelectTicker={(selected) => {
        router.push(`/stocks/${selected}?region=${region}`);
      }}
    />
  );
}
