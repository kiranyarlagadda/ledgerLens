import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";

type Account = {
  id: string;
  institution: string;
  accountType: string;
  name: string;
  currency: string;
};

const institutions = [
  { value: "sofi", label: "SoFi" },
  { value: "wellsfargo", label: "Wells Fargo" },
  { value: "chase", label: "Chase" },
  { value: "discover", label: "Discover" },
  { value: "robinhood", label: "Robinhood" },
  { value: "fidelity", label: "Fidelity" },
  { value: "sofi-invest", label: "SoFi Invest" },
];

const accountTypes = [
  { value: "bank", label: "Bank" },
  { value: "credit", label: "Credit" },
  { value: "brokerage", label: "Brokerage" },
];

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [form, setForm] = useState({
    institution: "sofi",
    accountType: "bank",
    name: "",
    currency: "USD",
  });

  async function loadAccounts() {
    const data = await apiFetch<{ accounts: Account[] }>("/accounts");
    setAccounts(data.accounts);
  }

  useEffect(() => {
    loadAccounts().catch((err) => setStatus(err.message));
  }, []);

  async function handleCreate() {
    setStatus(null);
    try {
      await apiFetch("/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setForm({ ...form, name: "" });
      await loadAccounts();
    } catch (err: any) {
      setStatus(err.message || "Failed");
    }
  }

  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Create account</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-4">
          <label className="text-sm text-slate-300">
            Institution
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={form.institution}
              onChange={(event) =>
                setForm({ ...form, institution: event.target.value })
              }
            >
              {institutions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-slate-300">
            Type
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={form.accountType}
              onChange={(event) =>
                setForm({ ...form, accountType: event.target.value })
              }
            >
              {accountTypes.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-slate-300">
            Name
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
            />
          </label>
          <label className="text-sm text-slate-300">
            Currency
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={form.currency}
              onChange={(event) =>
                setForm({ ...form, currency: event.target.value })
              }
            />
          </label>
        </div>
        <button
          className="mt-4 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900"
          onClick={handleCreate}
        >
          Create account
        </button>
        {status && <p className="mt-2 text-sm text-rose-200">{status}</p>}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Accounts</h2>
        <div className="mt-4 grid gap-3">
          {accounts.length === 0 && (
            <p className="text-sm text-slate-400">No accounts yet.</p>
          )}
          {accounts.map((account) => (
            <div
              key={account.id}
              className="rounded-lg border border-slate-800 bg-slate-950/40 p-4"
            >
              <div className="text-sm text-slate-400">
                {account.institution} · {account.accountType}
              </div>
              <div className="text-base font-semibold">{account.name}</div>
              <div className="text-xs text-slate-500">{account.currency}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
