import { useEffect, useState } from "react";
import { apiFetch, formatSignedCents } from "../lib/api";

type Account = { id: string; name: string };

type Category = { id: string; name: string };

type Transaction = {
  id: string;
  account_id: string;
  posted_date: string;
  amount_signed: string;
  description_raw: string;
  merchant_name: string | null;
  category_id: string | null;
  category_name?: string | null;
  notes?: string | null;
  is_transfer_override?: boolean | null;
};

export default function TransactionsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    accountId: "",
    from: "",
    to: "",
    categoryId: "",
    minAmount: "",
    maxAmount: "",
    q: "",
    merchant: "",
  });
  const [offset, setOffset] = useState(0);
  const limit = 50;

  useEffect(() => {
    apiFetch<{ accounts: Account[] }>("/accounts")
      .then((data) => setAccounts(data.accounts))
      .catch((err) => setStatus(err.message));

    apiFetch<{ categories: Category[] }>("/categories")
      .then((data) => setCategories(data.categories))
      .catch((err) => setStatus(err.message));
  }, []);

  async function loadTransactions() {
    const params = new URLSearchParams();
    if (filters.accountId) params.set("accountId", filters.accountId);
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    if (filters.categoryId) params.set("categoryId", filters.categoryId);
    if (filters.minAmount) params.set("minAmount", filters.minAmount);
    if (filters.maxAmount) params.set("maxAmount", filters.maxAmount);
    if (filters.q) params.set("q", filters.q);
    if (filters.merchant) params.set("merchant", filters.merchant);
    params.set("limit", String(limit));
    params.set("offset", String(offset));

    const data = await apiFetch<{ transactions: Transaction[] }>(
      `/transactions?${params.toString()}`
    );
    setTransactions(data.transactions);
  }

  useEffect(() => {
    loadTransactions().catch((err) => setStatus(err.message));
  }, [offset]);

  async function handleSearch() {
    setOffset(0);
    await loadTransactions();
  }

  async function updateTransaction(id: string, updates: any) {
    await apiFetch(`/transactions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    await loadTransactions();
  }

  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Filters</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="text-sm text-slate-300">
            Account
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={filters.accountId}
              onChange={(event) =>
                setFilters({ ...filters, accountId: event.target.value })
              }
            >
              <option value="">All</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-slate-300">
            Date from
            <input
              type="date"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={filters.from}
              onChange={(event) =>
                setFilters({ ...filters, from: event.target.value })
              }
            />
          </label>
          <label className="text-sm text-slate-300">
            Date to
            <input
              type="date"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={filters.to}
              onChange={(event) =>
                setFilters({ ...filters, to: event.target.value })
              }
            />
          </label>
          <label className="text-sm text-slate-300">
            Category
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={filters.categoryId}
              onChange={(event) =>
                setFilters({ ...filters, categoryId: event.target.value })
              }
            >
              <option value="">All</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-slate-300">
            Amount min (cents)
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={filters.minAmount}
              onChange={(event) =>
                setFilters({ ...filters, minAmount: event.target.value })
              }
            />
          </label>
          <label className="text-sm text-slate-300">
            Amount max (cents)
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={filters.maxAmount}
              onChange={(event) =>
                setFilters({ ...filters, maxAmount: event.target.value })
              }
            />
          </label>
          <label className="text-sm text-slate-300">
            Description search
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={filters.q}
              onChange={(event) => setFilters({ ...filters, q: event.target.value })}
            />
          </label>
          <label className="text-sm text-slate-300">
            Merchant search
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={filters.merchant}
              onChange={(event) =>
                setFilters({ ...filters, merchant: event.target.value })
              }
            />
          </label>
        </div>
        <button
          className="mt-4 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900"
          onClick={handleSearch}
        >
          Apply filters
        </button>
        {status && <p className="mt-2 text-sm text-rose-200">{status}</p>}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Transactions</h2>
          <div className="flex gap-2">
            <button
              className="rounded-lg border border-slate-700 px-3 py-1 text-xs"
              onClick={() => setOffset(Math.max(0, offset - limit))}
            >
              Prev
            </button>
            <button
              className="rounded-lg border border-slate-700 px-3 py-1 text-xs"
              onClick={() => setOffset(offset + limit)}
            >
              Next
            </button>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-950">
              <tr>
                <th className="px-3 py-2 text-left text-xs uppercase text-slate-400">Date</th>
                <th className="px-3 py-2 text-left text-xs uppercase text-slate-400">Description</th>
                <th className="px-3 py-2 text-left text-xs uppercase text-slate-400">Amount</th>
                <th className="px-3 py-2 text-left text-xs uppercase text-slate-400">Category</th>
                <th className="px-3 py-2 text-left text-xs uppercase text-slate-400">Transfer</th>
                <th className="px-3 py-2 text-left text-xs uppercase text-slate-400">Notes</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id} className="border-b border-slate-800">
                  <td className="px-3 py-2 text-slate-400">{tx.posted_date}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{tx.merchant_name || tx.description_raw}</div>
                    <div className="text-xs text-slate-500">{tx.description_raw}</div>
                  </td>
                  <td className="px-3 py-2">{formatSignedCents(tx.amount_signed)}</td>
                  <td className="px-3 py-2">
                    <select
                      className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                      value={tx.category_id ?? ""}
                      onChange={(event) =>
                        updateTransaction(tx.id, {
                          categoryId: event.target.value || null,
                        })
                      }
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-400">
                      <input
                        type="checkbox"
                        checked={tx.is_transfer_override === true}
                        onChange={(event) =>
                          updateTransaction(tx.id, {
                            isTransferOverride: event.target.checked,
                          })
                        }
                      />
                      Mark transfer
                    </label>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                      defaultValue={tx.notes ?? ""}
                      onBlur={(event) =>
                        updateTransaction(tx.id, { notes: event.target.value })
                      }
                    />
                  </td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                    No transactions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
