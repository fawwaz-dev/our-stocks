"use client";

import { useEffect, useState } from "react";
import type { TradingIdeasCollectionDTO } from "@/application/generate-trading-ideas.usecase";
import { useAppContext } from "@/components/providers/AppContext";
import { TradingIdeasView } from "@/features/trading-ideas/TradingIdeasView";

export default function TradingIdeasPage() {
  const { region, horizon } = useAppContext();
  const [data, setData] = useState<TradingIdeasCollectionDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetch(`/api/trading-ideas?region=${region}&horizon=${horizon}`)
      .then((res) => res.json())
      .then((json: TradingIdeasCollectionDTO) => {
        if (active && Array.isArray(json.ideas)) {
          setData(json);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [region, horizon]);

  return <TradingIdeasView region={region} data={data} loading={loading} />;
}
