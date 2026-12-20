import { useCallback, useEffect, useState } from "react";
import { dashboardApi } from "../api/client";
import type { DashboardPayload } from "../domain/types";

const fallback: DashboardPayload = {
  as_of: new Date(0).toISOString(),
  source: "frontend_demo_fallback",
  market_status: "Market closed",
  next_scan: "Monday · 15:40 IST",
  indices: [] as const,
  candidates: [] as const,
  account: { availableCash: 0, deployed: 0, openRisk: 0, todayPnl: 0 } as const,
  policy: { capitalCeiling: 50_000, riskPerTrade: 250, displayLimit: 50 },
  pendingOrders: [],
  scanCoverage: { eligibleCount: 0, evaluatedCount: 0, excludedCount: 0, missingSymbols: [] }
};

let refreshInterval: ReturnType<typeof setInterval> | null = null;

export function useDashboard() {
  const [data, setData] = useState<DashboardPayload>(fallback);
  const [connection, setConnection] = useState<"loading" | "connected" | "fallback">("loading");

  const refresh = useCallback(() => {
    const controller = new AbortController();
    dashboardApi.load()
      .then(payload => {
        if (!controller.signal.aborted) {
          setData(payload);
          setConnection("connected");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setConnection("fallback");
      });
    return controller;
  }, []);

  const refreshAutomatically = useCallback(() => {
    if (connection === "connected") {
      refresh();
    }
  }, [refresh, connection]);

  useEffect(() => {
    // Initial load
    const controller = refresh();
    return () => controller.abort();
  }, [refresh]);

  // Auto-refresh every 30 minutes when connected
  useEffect(() => {
    if (connection === "connected") {
      refreshInterval = setInterval(() => {
        refreshAutomatically();
      }, 30 * 60 * 1000);
    }
    return () => {
      if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
      }
    }
  }, [connection, refreshAutomatically]);

  return { data, connection, refresh, refreshAutomatically };
}
