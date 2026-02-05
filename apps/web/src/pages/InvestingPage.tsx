import { useEffect, useState } from "react";
import { apiFetch, formatCents } from "../lib/api";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";

type Account = { id: string; name: string; accountType: string };

type Holding = {
  symbol: string;
  name: string | null;
  quantity?: string;
  price?: string | null;
  market_value: string;
  cost_basis?: string | null;
};

const colors = ["#38bdf8", "#a855f7", "#f59e0b", "#22c55e", "#ef4444", "#14b8a6"];

export default function InvestingPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState("");
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ accounts: Account[] }>("/accounts")
      .then((data) => {
        const brokerages = data.accounts.filter(
          (acct) => acct.accountType === "brokerage"
        );
        setAccounts(brokerages);
        if (brokerages.length > 0) {
          setSelected(brokerages[0].id);
        }
      })
      .catch((err) => setStatus(err.message));
  }, []);

  async function loadHoldings(accountId: string) {
    const params = accountId ? `?accountId=${accountId}` : "";
    const data = await apiFetch<{ holdings: Holding[] }>(
      `/investing/holdings${params}`
    );
    setHoldings(data.holdings ?? []);
  }

  useEffect(() => {
    if (selected) {
      loadHoldings(selected).catch((err) => setStatus(err.message));
    }
  }, [selected]);

  const pieData = holdings.map((holding) => ({
    name: holding.symbol,
    value: Number(holding.market_value),
  }));

  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Investing</h2>
        <div className="mt-4 flex gap-4">
          <label className="text-sm text-slate-300">
            Brokerage account
            <select
              className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {status && <p className="mt-2 text-sm text-rose-200">{status}</p>}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="text-base font-semibold">Allocation</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={100}>
                  {pieData.map((entry, index) => (
                    <Cell key={entry.name} fill={colors[index % colors.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: any) => formatCents(value)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="text-base font-semibold">Holdings</h3>
          <div className="mt-4 max-h-64 overflow-auto text-sm">
            {holdings.map((holding) => (
              <div key={holding.symbol} className="border-b border-slate-800 py-2">
                <div className="font-medium">{holding.symbol}</div>
                <div className="text-xs text-slate-400">
                  {holding.name || ""}
                </div>
                <div className="text-sm">{formatCents(holding.market_value)}</div>
              </div>
            ))}
            {holdings.length === 0 && (
              <p className="text-slate-400">No holdings yet.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
