"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ScreenerRowDTO } from "@/application/screen-stocks.usecase";
import { useAppContext } from "@/components/providers/AppContext";
import { StockScreenerView } from "@/features/screener/StockScreenerView";
import type { ScreenerSnapshotRecord } from "@/infrastructure/screener/screener-snapshot.store";

export default function ScreenerPage() {
  const router = useRouter();
  const { region, horizon } = useAppContext();

  const [rows, setRows] = useState<readonly ScreenerRowDTO[]>([]);
  const [indices, setIndices] = useState<
    readonly { code: string; label: string }[]
  >([]);
  const [sectors, setSectors] = useState<
    readonly { code: string; name: string }[]
  >([]);
  const [liveSyncedCount, setLiveSyncedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncingBatch, setSyncingBatch] = useState(false);

  const applyPayload = (payload: ScreenerSnapshotRecord) => {
    if (Array.isArray(payload.stocks)) {
      setRows(payload.stocks);
      setIndices(payload.availableIndices ?? []);
      setSectors(payload.availableSectors ?? []);
      setLiveSyncedCount(payload.liveSyncedCount ?? 0);
      setTotalCount(payload.totalCount ?? payload.stocks.length);
      setGeneratedAt(payload.generatedAt ?? null);
    }
  };

  const triggerBatchSync = useCallback(async () => {
    setSyncingBatch(true);
    try {
      const res = await fetch(
        `/api/screener?region=${region}&horizon=${horizon}&syncBatch=1`
      );
      if (res.ok) {
        const payload = (await res.json()) as ScreenerSnapshotRecord;
        applyPayload(payload);
      }
    } finally {
      setSyncingBatch(false);
    }
  }, [region, horizon]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetch(`/api/screener?region=${region}&horizon=${horizon}`)
      .then((res) => res.json())
      .then((json: ScreenerSnapshotRecord) => {
        if (!active) return;
        applyPayload(json);
        setLoading(false);

        // Bila baru cold-start (belum ada batch live Yahoo yang di-hydrate), otomatis jalankan 1 gelombang batch di belakang layar!
        if ((json.liveSyncedCount ?? 0) === 0) {
          setSyncingBatch(true);
          fetch(`/api/screener?region=${region}&horizon=${horizon}&syncBatch=1`)
            .then((r) => r.json())
            .then((updated: ScreenerSnapshotRecord) => {
              if (active) applyPayload(updated);
            })
            .finally(() => {
              if (active) setSyncingBatch(false);
            });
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
      availableSectors={sectors}
      rows={rows}
      liveSyncedCount={liveSyncedCount}
      totalCount={totalCount}
      generatedAt={generatedAt}
      loading={loading}
      syncingBatch={syncingBatch}
      onSyncNextBatch={() => void triggerBatchSync()}
      onSelectTicker={(selected) => {
        router.push(`/stocks/${selected}?region=${region}`);
      }}
    />
  );
}
