import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../lib/api";

type Account = {
  id: string;
  accountType: string;
  name: string;
};

type PreviewResponse = {
  uploadId: string;
  accountId: string;
  filename: string;
  detectedType: string;
  columns: string[];
  rows: Record<string, string>[];
  warnings: string[];
};

export default function ImportsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const brokerageAccounts = accounts.filter(
    (account) => account.accountType === "brokerage"
  );
  const [selectedAccount, setSelectedAccount] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [holdingsPreview, setHoldingsPreview] = useState<PreviewResponse | null>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [holdingsFile, setHoldingsFile] = useState<File | null>(null);

  useEffect(() => {
    apiFetch<{ accounts: Account[] }>("/accounts")
      .then((data) => {
        setAccounts(data.accounts);
        if (data.accounts.length > 0) {
          setSelectedAccount(data.accounts[0].id);
        }
      })
      .catch((err) => setStatus(err.message));
  }, []);

  async function loadBatches(accountId: string) {
    const data = await apiFetch<{ batches: any[] }>(
      `/accounts/${accountId}/imports`
    );
    setBatches(data.batches);
  }

  useEffect(() => {
    if (selectedAccount) {
      loadBatches(selectedAccount).catch((err) => setStatus(err.message));
    }
  }, [selectedAccount]);

  async function handlePreview() {
    if (!selectedAccount || !file) {
      setStatus("Select an account and file first");
      return;
    }
    setStatus(null);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(
        `/api/accounts/${selectedAccount}/imports/preview`,
        {
          method: "POST",
          credentials: "include",
          body: formData,
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Preview failed");
      }
      const data = (await res.json()) as PreviewResponse;
      setPreview(data);
      await loadBatches(selectedAccount);
    } catch (err: any) {
      setStatus(err.message || "Preview failed");
    }
  }

  async function handleCommit() {
    if (!preview) {
      return;
    }
    setStatus(null);
    try {
      await apiFetch(`/accounts/${preview.accountId}/imports/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadId: preview.uploadId }),
      });
      setPreview(null);
      setFile(null);
      await loadBatches(preview.accountId);
      setStatus("Import queued. Refresh to see status updates.");
    } catch (err: any) {
      setStatus(err.message || "Commit failed");
    }
  }

  async function handleHoldingsPreview() {
    if (!selectedAccount || !holdingsFile) {
      setStatus("Select an account and file first");
      return;
    }
    setStatus(null);
    const formData = new FormData();
    formData.append("file", holdingsFile);

    try {
      const res = await fetch(
        `/api/accounts/${selectedAccount}/holdings/preview`,
        {
          method: "POST",
          credentials: "include",
          body: formData,
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Preview failed");
      }
      const data = (await res.json()) as PreviewResponse;
      setHoldingsPreview(data);
    } catch (err: any) {
      setStatus(err.message || "Preview failed");
    }
  }

  async function handleHoldingsCommit() {
    if (!holdingsPreview) {
      return;
    }
    setStatus(null);
    try {
      await apiFetch(`/accounts/${holdingsPreview.accountId}/holdings/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadId: holdingsPreview.uploadId }),
      });
      setHoldingsPreview(null);
      setHoldingsFile(null);
      setStatus("Holdings import queued.");
    } catch (err: any) {
      setStatus(err.message || "Commit failed");
    }
  }

  const columns = useMemo(() => preview?.columns ?? [], [preview]);
  const holdingsColumns = useMemo(
    () => holdingsPreview?.columns ?? [],
    [holdingsPreview]
  );

  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Transaction import</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm text-slate-300">
            Account
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={selectedAccount}
              onChange={(event) => setSelectedAccount(event.target.value)}
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-slate-300">
            Statement file
            <input
              type="file"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              accept=".csv,.ofx,.qfx"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        <button
          className="mt-4 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900"
          onClick={handlePreview}
        >
          Generate preview
        </button>
        {status && <p className="mt-2 text-sm text-rose-200">{status}</p>}
      </div>

      {preview && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Preview rows</h3>
            <span className="text-xs text-slate-500">
              Upload ID: {preview.uploadId}
            </span>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-950">
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col}
                      className="px-3 py-2 text-left text-xs uppercase tracking-wide text-slate-400"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row, idx) => (
                  <tr key={idx} className="border-b border-slate-800">
                    {columns.map((col) => (
                      <td key={col} className="px-3 py-2">
                        {row[col]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="mt-4 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900"
            onClick={handleCommit}
          >
            Commit import
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h3 className="text-lg font-semibold">Holdings snapshot import</h3>
        {brokerageAccounts.length === 0 && (
          <p className="mt-2 text-sm text-slate-400">
            Create a brokerage account to import holdings.
          </p>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm text-slate-300">
            Brokerage account
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={selectedAccount}
              onChange={(event) => setSelectedAccount(event.target.value)}
            >
              {brokerageAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-slate-300">
            Holdings CSV
            <input
              type="file"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              accept=".csv"
              onChange={(event) => setHoldingsFile(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        <button
          className="mt-4 rounded-lg bg-sky-400 px-4 py-2 text-sm font-semibold text-slate-900"
          onClick={handleHoldingsPreview}
        >
          Preview holdings
        </button>
      </div>

      {holdingsPreview && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Holdings preview</h3>
            <span className="text-xs text-slate-500">
              Upload ID: {holdingsPreview.uploadId}
            </span>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-950">
                <tr>
                  {holdingsColumns.map((col) => (
                    <th
                      key={col}
                      className="px-3 py-2 text-left text-xs uppercase tracking-wide text-slate-400"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {holdingsPreview.rows.map((row, idx) => (
                  <tr key={idx} className="border-b border-slate-800">
                    {holdingsColumns.map((col) => (
                      <td key={col} className="px-3 py-2">
                        {row[col]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="mt-4 rounded-lg bg-sky-400 px-4 py-2 text-sm font-semibold text-slate-900"
            onClick={handleHoldingsCommit}
          >
            Commit holdings
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h3 className="text-lg font-semibold">Import batches</h3>
        <div className="mt-4 grid gap-3 text-sm">
          {batches.length === 0 && (
            <p className="text-slate-400">No imports yet.</p>
          )}
          {batches.map((batch) => (
            <div
              key={batch.id}
              className="rounded-lg border border-slate-800 bg-slate-950/40 p-4"
            >
              <div className="text-slate-400">
                {batch.original_filename} · {batch.source_type}
              </div>
              <div className="text-sm">Status: {batch.status}</div>
              {batch.stats && (
                <div className="text-xs text-slate-500">
                  Rows: {batch.stats.rowsParsed ?? 0}, Inserted: {" "}
                  {batch.stats.rowsInserted ?? 0}, Duplicates: {" "}
                  {batch.stats.duplicates ?? 0}
                </div>
              )}
              {batch.error_log && (
                <div className="mt-2 text-xs text-rose-200">
                  Errors:{" "}
                  {Array.isArray(batch.error_log) ? batch.error_log.length : 1}
                </div>
              )}
              <button
                className="mt-3 rounded-lg border border-slate-700 px-3 py-1 text-xs"
                onClick={async () => {
                  await apiFetch(`/imports/${batch.id}`, { method: "DELETE" });
                  await loadBatches(selectedAccount);
                }}
              >
                Delete batch
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
