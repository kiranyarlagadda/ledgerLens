export default function SettingsPage() {
  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Settings</h2>
        <p className="mt-2 text-sm text-slate-400">
          Local-only configuration lives in environment variables. Bind address is
          enforced server-side. Use SSH tunneling for remote access.
        </p>
      </div>
    </section>
  );
}
