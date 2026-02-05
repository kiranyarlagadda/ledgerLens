import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";

type Category = { id: string; name: string; type: string };

type Rule = {
  id: string;
  priority: number;
  matchType: string;
  matchValue: string;
  categoryId: string | null;
  merchantOverride?: string | null;
  active: boolean;
};

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [ruleSummary, setRuleSummary] = useState<any[]>([]);
  const [categoryForm, setCategoryForm] = useState({
    name: "",
    type: "expense",
  });
  const [ruleForm, setRuleForm] = useState({
    priority: 100,
    matchType: "contains",
    matchValue: "",
    categoryId: "",
  });

  async function load() {
    const cat = await apiFetch<{ categories: Category[] }>("/categories");
    setCategories(cat.categories);
    const rulesData = await apiFetch<{ rules: Rule[] }>("/rules");
    setRules(rulesData.rules);
  }

  useEffect(() => {
    load().catch((err) => setStatus(err.message));
  }, []);

  async function handleCreateCategory() {
    setStatus(null);
    try {
      await apiFetch("/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(categoryForm),
      });
      setCategoryForm({ name: "", type: "expense" });
      await load();
    } catch (err: any) {
      setStatus(err.message || "Failed");
    }
  }

  async function handleUpdateCategory(category: Category) {
    const name = window.prompt("Update category name", category.name);
    if (!name) return;
    await apiFetch(`/categories/${category.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    await load();
  }

  async function handleCreateRule() {
    setStatus(null);
    try {
      await apiFetch("/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...ruleForm,
          categoryId: ruleForm.categoryId || null,
        }),
      });
      setRuleForm({ priority: 100, matchType: "contains", matchValue: "", categoryId: "" });
      await load();
    } catch (err: any) {
      setStatus(err.message || "Failed");
    }
  }

  async function handlePreviewRules() {
    const result = await apiFetch<{ summary: any[] }>("/rules/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dryRun: true }),
    });
    setRuleSummary(result.summary);
  }

  async function handleApplyRules() {
    await apiFetch("/rules/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dryRun: false }),
    });
    await load();
  }

  return (
    <section className="grid gap-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Categories</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="text-sm text-slate-300">
            Name
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={categoryForm.name}
              onChange={(event) =>
                setCategoryForm({ ...categoryForm, name: event.target.value })
              }
            />
          </label>
          <label className="text-sm text-slate-300">
            Type
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={categoryForm.type}
              onChange={(event) =>
                setCategoryForm({ ...categoryForm, type: event.target.value })
              }
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="transfer">Transfer</option>
              <option value="investment">Investment</option>
            </select>
          </label>
        </div>
        <button
          className="mt-4 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900"
          onClick={handleCreateCategory}
        >
          Create category
        </button>
        <div className="mt-4 grid gap-2 text-sm text-slate-300">
          {categories.map((category) => (
            <div key={category.id} className="flex items-center justify-between">
              <span>{category.name}</span>
              <button
                className="rounded border border-slate-700 px-2 py-1 text-xs"
                onClick={() => handleUpdateCategory(category)}
              >
                Edit
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold">Rules</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-4">
          <label className="text-sm text-slate-300">
            Priority
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={ruleForm.priority}
              onChange={(event) =>
                setRuleForm({ ...ruleForm, priority: Number(event.target.value) })
              }
            />
          </label>
          <label className="text-sm text-slate-300">
            Match type
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={ruleForm.matchType}
              onChange={(event) =>
                setRuleForm({ ...ruleForm, matchType: event.target.value })
              }
            >
              <option value="contains">Contains</option>
              <option value="startsWith">Starts with</option>
              <option value="regex">Regex</option>
            </select>
          </label>
          <label className="text-sm text-slate-300">
            Match value
            <input
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={ruleForm.matchValue}
              onChange={(event) =>
                setRuleForm({ ...ruleForm, matchValue: event.target.value })
              }
            />
          </label>
          <label className="text-sm text-slate-300">
            Category
            <select
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={ruleForm.categoryId}
              onChange={(event) =>
                setRuleForm({ ...ruleForm, categoryId: event.target.value })
              }
            >
              <option value="">Uncategorized</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          className="mt-4 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900"
          onClick={handleCreateRule}
        >
          Create rule
        </button>
        <div className="mt-4 flex gap-2">
          <button
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs"
            onClick={handlePreviewRules}
          >
            Preview rule impact
          </button>
          <button
            className="rounded-lg bg-sky-400 px-3 py-2 text-xs font-semibold text-slate-900"
            onClick={handleApplyRules}
          >
            Apply rules
          </button>
        </div>
        {ruleSummary.length > 0 && (
          <div className="mt-3 text-xs text-slate-400">
            {ruleSummary.map((item) => (
              <div key={item.ruleId}>
                Rule {item.ruleId}: {item.updated} transactions
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h3 className="text-lg font-semibold">Existing rules</h3>
        <div className="mt-4 grid gap-3 text-sm">
          {rules.map((rule) => (
            <div key={rule.id} className="rounded-lg border border-slate-800 bg-slate-950/40 p-4">
              <div className="text-slate-400">Priority {rule.priority}</div>
              <div className="text-sm">
                {rule.matchType} → {rule.matchValue}
              </div>
            </div>
          ))}
        </div>
      </div>

      {status && <p className="text-sm text-rose-200">{status}</p>}
    </section>
  );
}
