import { Link } from "react-router-dom";

export default function HomePage() {
  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Welcome to LedgerLens</h2>
        <p className="mt-2 text-sm text-slate-400">
          Start by creating accounts, importing statements, and exploring analytics.
        </p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <Link className="rounded-lg bg-emerald-400 px-4 py-2 font-semibold text-slate-900" to="/accounts">
            Create accounts
          </Link>
          <Link className="rounded-lg border border-slate-700 px-4 py-2" to="/imports">
            Import statements
          </Link>
          <Link className="rounded-lg border border-slate-700 px-4 py-2" to="/spending">
            View spending
          </Link>
        </div>
      </div>
    </section>
  );
}
