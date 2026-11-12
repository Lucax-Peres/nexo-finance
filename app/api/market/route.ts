import {
  latestReading,
  marketSeries,
  seriesUrl,
  type Indicator,
  type MarketData,
} from "@/lib/market";

// Public, non-personal data. Each instance keeps a copy for a few hours and the
// CDN caches the response, so the Banco Central is queried rarely.
export const dynamic = "force-dynamic";
const FRESH_MS = 3 * 60 * 60 * 1000;
const cache = globalThis as unknown as {
  nexoMarket?: { at: number; data: MarketData };
};

async function load(): Promise<MarketData> {
  const entries = await Promise.all(
    (Object.entries(marketSeries) as [Indicator, number][]).map(
      async ([key, code]) => {
        try {
          const response = await fetch(seriesUrl(code), {
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
            headers: { accept: "application/json" },
          });
          if (!response.ok) return [key, null] as const;
          return [key, latestReading(await response.json())] as const;
        } catch {
          return [key, null] as const;
        }
      },
    ),
  );
  return {
    updatedAt: new Date().toISOString(),
    indicators: Object.fromEntries(
      entries.filter(([, reading]) => reading !== null),
    ),
  };
}

export async function GET() {
  const now = Date.now(),
    cached = cache.nexoMarket;
  let data = cached && now - cached.at < FRESH_MS ? cached.data : null;
  if (!data) {
    const fresh = await load();
    // Keep the previous copy when the Banco Central is unavailable.
    if (Object.keys(fresh.indicators).length || !cached) {
      cache.nexoMarket = { at: now, data: fresh };
      data = fresh;
    } else data = cached.data;
  }
  return Response.json(data, {
    headers: {
      "Cache-Control": Object.keys(data.indicators).length
        ? "public, s-maxage=10800, stale-while-revalidate=86400"
        : "no-store",
    },
  });
}
