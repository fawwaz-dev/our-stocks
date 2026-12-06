"use client";

import { useEffect, useState } from "react";
import type { MarketPulseDTO } from "@/application/get-market-pulse.usecase";
import { useAppContext } from "@/components/providers/AppContext";
import { MarketHomeView } from "@/features/home/MarketHomeView";

export default function BerandaPage() {
  const { region, horizon } = useAppContext();
  const [pulse, setPulse] = useState<MarketPulseDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/market-pulse?region=${region}&horizon=${horizon}`)
      .then((res) => res.json())
      .then((json) => {
        if (active && !json.error) {
          setPulse(json as MarketPulseDTO);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [region, horizon]);

  return <MarketHomeView pulse={pulse} loading={loading} />;
}
