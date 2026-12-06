"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ScreenerRowDTO } from "@/application/screen-stocks.usecase";
import { useAppContext } from "@/components/providers/AppContext";
import { StockScreenerView } from "@/features/screener/StockScreenerView";

export default function ScreenerPage() {
  const router = useRouter();
  const { region, horizon } = useAppContext();
  const [rows, setRows] = useState<readonly ScreenerRowDTO[]>([]);
  const [indices, setIndices] = useState<readonly { code: string; label: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/screener?region=${region}&horizon=${horizon}`)
      .then((res) => res.json())
      .then((json) => {
        if (active && Array.isArray(json.stocks)) {
          setRows(json.stocks as ScreenerRowDTO[]);
          setIndices(json.availableIndices ?? []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [region, horizon]);

  return (
    <StockScreenerView
      region={region}
      availableIndices={indices}
      rows={rows}
      loading={loading}
      onSelectTicker={(selected) => {
        router.push(`/stocks/${selected}?region=${region}`);
      }}
    />
  );
}
