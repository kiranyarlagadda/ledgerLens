import { useEffect, useState } from "react";
import { apiFetch, formatCents } from "../lib/api";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - 90);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

export default function SpendingPage() {
  const [range, setRange] = useState(defaultRange());
  const [data, setData] = useState<any>(null);
  const [merchants, setMerchants] = useState<any[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  async function load() {
    const params = new URLSearchParams({ from: range.from, to: range.to });
    const [result, merchantResult] = await Promise.all([
      apiFetch(`/analytics/spending?${params.toString()}`),
      apiFetch(`/analytics/merchants?${params.toString()}`),
    ]);
    setData(result);
    setMerchants((merchantResult as any).merchants ?? []);
  }

  useEffect(() => {
    load().catch((err) => setStatus(err.message));
  }, []);

  const categoryData = (data?.byCategory || []).map((item: any) => ({
    name: item.category_name || "Uncategorized",
    total: Number(item.total),
  }));

  const monthlyTotals = () => {
    if (!data?.monthly) return [];
    const map = new Map<string, number>();
    data.monthly.forEach((row: any) => {
      const month = row.month;
      map.set(month, (map.get(month) ?? 0) + Number(row.total));
    });
    return Array.from(map.entries()).map(([month, total]) => ({ month, total }));
  };

  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Spending</h2>
        <div className="mt-4 flex gap-4">
          <label className="text-sm text-slate-300">
            From
            <input
              type="date"
              className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={range.from}
              onChange={(event) => setRange({ ...range, from: event.target.value })}
            />
          </label>
          <label className="text-sm text-slate-300">
            To
            <input
              type="date"
              className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={range.to}
              onChange={(event) => setRange({ ...range, to: event.target.value })}
            />
          </label>
          <button
            className="mt-6 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900"
            onClick={() => load().catch((err) => setStatus(err.message))}
          >
            Refresh
          </button>
        </div>
        {status && <p className="mt-2 text-sm text-rose-200">{status}</p>}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="text-base font-semibold">By category</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData}>
                <XAxis dataKey="name" hide />
                <YAxis tickFormatter={(v) => `$${(v / 100).toFixed(0)}`} />
                <Tooltip formatter={(value: any) => formatCents(value)} />
                <Bar dataKey="total" fill="#34d399" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="text-base font-semibold">Monthly trend</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTotals()}>
                <XAxis dataKey="month" hide />
                <YAxis tickFormatter={(v) => `$${(v / 100).toFixed(0)}`} />
                <Tooltip formatter={(value: any) => formatCents(value)} />
                <Line type="monotone" dataKey="total" stroke="#38bdf8" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {data?.uncategorized && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="text-base font-semibold">Uncategorized funnel</h3>
          <p className="mt-2 text-sm text-slate-400">
            {data.uncategorized.count} transactions ·{" "}
            {formatCents(data.uncategorized.total || 0)}
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h3 className="text-base font-semibold">Top merchants</h3>
        <div className="mt-3 grid gap-2 text-sm">
          {merchants.slice(0, 10).map((merchant) => (
            <div key={merchant.merchant} className="flex items-center justify-between">
              <span className="text-slate-300">{merchant.merchant}</span>
              <span className="text-slate-400">{formatCents(merchant.total)}</span>
            </div>
          ))}
          {merchants.length === 0 && (
            <p className="text-slate-400">No merchant data yet.</p>
          )}
        </div>
      </div>
    </section>
  );
}
