import { useEffect, useState } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { apiFetch } from "./lib/api";
import AccountsPage from "./pages/AccountsPage";
import ImportsPage from "./pages/ImportsPage";
import TransactionsPage from "./pages/TransactionsPage";
import CategoriesPage from "./pages/CategoriesPage";
import SpendingPage from "./pages/SpendingPage";
import CashflowPage from "./pages/CashflowPage";
import NetWorthPage from "./pages/NetWorthPage";
import InvestingPage from "./pages/InvestingPage";
import SettingsPage from "./pages/SettingsPage";
import HomePage from "./pages/HomePage";

type SessionState = {
  authenticated: boolean;
};

export default function App() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<SessionState>("/auth/session")
      .then(setSession)
      .catch((err) => {
        setError(err.message);
        setSession({ authenticated: false });
      });
  }, []);

  if (!session) {
    return <div className="p-8">Loading…</div>;
  }

  if (!session.authenticated) {
    return (
      <AuthScreen
        onAuthed={() => setSession({ authenticated: true })}
        error={error}
      />
    );
  }

  return (
    <AppShell
      onLogout={() => setSession({ authenticated: false })}
      error={error}
    />
  );
}

function AuthScreen({
  onAuthed,
  error,
}: {
  onAuthed: () => void;
  error: string | null;
}) {
  const [mode, setMode] = useState<"login" | "bootstrap">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  async function handleSubmit() {
    setStatus(null);
    try {
      const path = mode === "login" ? "/auth/login" : "/auth/bootstrap";
      await apiFetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      onAuthed();
    } catch (err: any) {
      setStatus(err.message || "Failed");
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-8 shadow-xl shadow-slate-950/40">
          <h1 className="text-3xl font-semibold">LedgerLens</h1>
          <p className="mt-2 text-sm text-slate-400">
            Local-only finance analyzer
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <div className="mt-6 flex gap-2 text-sm">
            <button
              className={`rounded-full px-3 py-1 ${
                mode === "login"
                  ? "bg-slate-100 text-slate-900"
                  : "bg-slate-800 text-slate-200"
              }`}
              onClick={() => setMode("login")}
            >
              Login
            </button>
            <button
              className={`rounded-full px-3 py-1 ${
                mode === "bootstrap"
                  ? "bg-slate-100 text-slate-900"
                  : "bg-slate-800 text-slate-200"
              }`}
              onClick={() => setMode("bootstrap")}
            >
              First-time setup
            </button>
          </div>

          <div className="mt-6 grid gap-3">
            <label className="text-sm text-slate-300">
              Username
              <input
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label className="text-sm text-slate-300">
              Password
              <input
                type="password"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button
              className="mt-2 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900"
              onClick={handleSubmit}
            >
              {mode === "login" ? "Login" : "Create admin"}
            </button>
            {status && (
              <div className="text-sm text-rose-200">{status}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AppShell({
  onLogout,
  error,
}: {
  onLogout: () => void;
  error: string | null;
}) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-xl font-semibold">LedgerLens</h1>
            <p className="text-xs text-slate-500">Local-only finance analyzer</p>
          </div>
          <nav className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
            <Link className="hover:text-white" to="/">
              Home
            </Link>
            <Link className="hover:text-white" to="/accounts">
              Accounts
            </Link>
            <Link className="hover:text-white" to="/imports">
              Imports
            </Link>
            <Link className="hover:text-white" to="/transactions">
              Transactions
            </Link>
            <Link className="hover:text-white" to="/categories">
              Categories/Rules
            </Link>
            <Link className="hover:text-white" to="/spending">
              Spending
            </Link>
            <Link className="hover:text-white" to="/cashflow">
              Cashflow
            </Link>
            <Link className="hover:text-white" to="/net-worth">
              Net worth
            </Link>
            <Link className="hover:text-white" to="/investing">
              Investing
            </Link>
            <Link className="hover:text-white" to="/settings">
              Settings
            </Link>
            <button
              className="rounded-full border border-slate-700 px-3 py-1 text-xs"
              onClick={onLogout}
            >
              Logout
            </button>
          </nav>
        </div>
      </header>

      {error && (
        <div className="mx-auto mt-4 max-w-6xl rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <main className="mx-auto max-w-6xl px-6 py-8">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/imports" element={<ImportsPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/spending" element={<SpendingPage />} />
          <Route path="/cashflow" element={<CashflowPage />} />
          <Route path="/net-worth" element={<NetWorthPage />} />
          <Route path="/investing" element={<InvestingPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<AccountsPage />} />
        </Routes>
      </main>
    </div>
  );
}
