import { useEffect, useState } from "react";
import { apiFetch, formatCents } from "../lib/api";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - 90);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

export default function CashflowPage() {
  const [range, setRange] = useState(defaultRange());
  const [data, setData] = useState<any[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  async function load() {
    const params = new URLSearchParams({ from: range.from, to: range.to });
    const result = await apiFetch<{ monthly: any[] }>(
      `/analytics/cashflow?${params.toString()}`
    );
    setData(result.monthly);
  }

  useEffect(() => {
    load().catch((err) => setStatus(err.message));
  }, []);

  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Cashflow</h2>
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

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <XAxis dataKey="month" hide />
              <YAxis tickFormatter={(v) => `$${(v / 100).toFixed(0)}`} />
              <Tooltip formatter={(value: any) => formatCents(value)} />
              <Line type="monotone" dataKey="income" stroke="#34d399" strokeWidth={2} />
              <Line type="monotone" dataKey="expenses" stroke="#f87171" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
