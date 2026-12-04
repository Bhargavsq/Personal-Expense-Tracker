import React, { useEffect, useMemo, useState } from "react";

const STORAGE_PREFIX = "expense-tracker-savings-goals";
const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
});

const formatAmount = (amount) => currencyFormatter.format(Number(amount) || 0);

const getGoalsStorageKey = () => {
    try {
        const user = JSON.parse(localStorage.getItem("user") || "{}");
        const identity = user._id || user.id || user.email || "local";
        return `${STORAGE_PREFIX}-${encodeURIComponent(identity)}`;
    } catch {
        return `${STORAGE_PREFIX}-local`;
    }
};

const readGoals = (storageKey) => {
    try {
        const savedGoals = JSON.parse(localStorage.getItem(storageKey) || "[]");
        return Array.isArray(savedGoals) ? savedGoals : [];
    } catch {
        return [];
    }
};

const createId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const parseLocalDate = (value) => {
    if (!value) return null;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
};

const formatDate = (value) => {
    const date = parseLocalDate(value);
    return date ? date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "No target date";
};

const getGoalTiming = (goal) => {
    if (Number(goal.savedAmount) >= Number(goal.targetAmount)) return { label: "Goal reached", color: "bg-emerald-50 text-emerald-700" };
    const targetDate = parseLocalDate(goal.targetDate);
    if (!targetDate) return { label: "No target date", color: "bg-gray-100 text-gray-600" };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysRemaining = Math.round((targetDate.getTime() - today.getTime()) / 86400000);
    if (daysRemaining < 0) return { label: "Past target date", color: "bg-red-50 text-red-700" };
    if (daysRemaining === 0) return { label: "Target date today", color: "bg-amber-50 text-amber-700" };
    if (daysRemaining <= 30) return { label: `${daysRemaining} days left`, color: "bg-amber-50 text-amber-700" };
    return { label: `${daysRemaining} days left`, color: "bg-blue-50 text-blue-700" };
};

function Goals() {
    const storageKey = getGoalsStorageKey();
    const [goals, setGoals] = useState(() => readGoals(storageKey));
    const [formOpen, setFormOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [storageError, setStorageError] = useState("");
    const [contributions, setContributions] = useState({});
    const [formData, setFormData] = useState({
        name: "",
        targetAmount: "",
        targetDate: "",
        savedAmount: "0"
    });

    useEffect(() => {
        try {
            localStorage.setItem(storageKey, JSON.stringify(goals));
            setStorageError("");
        } catch {
            setStorageError("Could not save goals in this browser. Check available browser storage and try again.");
        }
    }, [goals, storageKey]);

    const sortedGoals = useMemo(
        () => [...goals].sort((a, b) => (a.targetDate || "").localeCompare(b.targetDate || "")),
        [goals]
    );
    const activeGoals = goals.filter((goal) => Number(goal.savedAmount) < Number(goal.targetAmount));
    const totalSaved = goals.reduce((sum, goal) => sum + (Number(goal.savedAmount) || 0), 0);
    const totalRemaining = goals.reduce((sum, goal) => sum + Math.max((Number(goal.targetAmount) || 0) - (Number(goal.savedAmount) || 0), 0), 0);

    const handleChange = (event) => {
        setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
    };

    const resetForm = () => {
        setFormData({ name: "", targetAmount: "", targetDate: "", savedAmount: "0" });
        setEditingId(null);
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        const targetAmount = Number(formData.targetAmount);
        const savedAmount = Number(formData.savedAmount || 0);
        if (!formData.name.trim() || !Number.isFinite(targetAmount) || targetAmount <= 0 || !Number.isFinite(savedAmount) || savedAmount < 0) return;

        const existingGoal = goals.find((goal) => goal.id === editingId);
        const nextGoal = {
            id: editingId || createId(),
            name: formData.name.trim(),
            targetAmount,
            targetDate: formData.targetDate,
            savedAmount,
            createdAt: existingGoal?.createdAt || new Date().toISOString()
        };
        setGoals((current) => [nextGoal, ...current.filter((goal) => goal.id !== nextGoal.id)]);
        resetForm();
        setFormOpen(false);
    };

    const handleEdit = (goal) => {
        setEditingId(goal.id);
        setFormData({
            name: goal.name,
            targetAmount: String(goal.targetAmount),
            targetDate: goal.targetDate || "",
            savedAmount: String(goal.savedAmount || 0)
        });
        setFormOpen(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const handleDelete = (goal) => {
        if (!window.confirm(`Delete the “${goal.name}” savings goal?`)) return;
        setGoals((current) => current.filter((item) => item.id !== goal.id));
        if (editingId === goal.id) resetForm();
    };

    const handleContribution = (event, goal) => {
        event.preventDefault();
        const amount = Number(contributions[goal.id]);
        if (!Number.isFinite(amount) || amount <= 0) return;

        setGoals((current) => current.map((item) => item.id === goal.id
            ? { ...item, savedAmount: (Number(item.savedAmount) || 0) + amount }
            : item
        ));
        setContributions((current) => ({ ...current, [goal.id]: "" }));
    };

    return (
        <section className="mx-auto w-full max-w-7xl">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800">Savings Goals</h2>
                    <p className="mt-1 text-sm text-gray-500">Plan ahead, add savings, and track your progress.</p>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        if (formOpen) resetForm();
                        setFormOpen((open) => !open);
                    }}
                    className="inline-flex items-center justify-center rounded-xl bg-blue-500/90 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-600"
                >
                    {formOpen ? "Close form" : "Create goal"}
                </button>
            </div>

            {storageError && (
                <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{storageError}</p>
            )}

            <div className="mb-6 grid gap-4 sm:grid-cols-3">
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Active goals</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{activeGoals.length}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Total saved</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{formatAmount(totalSaved)}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Still to save</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{formatAmount(totalRemaining)}</p>
                </article>
            </div>

            {formOpen && (
                <article className="mb-6 rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl sm:p-6">
                    <div className="mb-5">
                        <h3 className="font-semibold text-gray-800">{editingId ? "Edit savings goal" : "Create a savings goal"}</h3>
                        <p className="mt-1 text-sm text-gray-500">Set a target and add your current savings to get started.</p>
                    </div>
                    <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
                        <label className="text-sm font-medium text-gray-700" htmlFor="goal-name">
                            Goal name
                            <input id="goal-name" name="name" value={formData.name} onChange={handleChange} placeholder="e.g. Emergency fund" required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="goal-target-amount">
                            Target amount
                            <div className="mt-1.5 flex items-center rounded-xl border border-gray-200 bg-white/70 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                                <span className="pl-4 text-gray-500">₹</span>
                                <input id="goal-target-amount" name="targetAmount" type="number" min="0.01" step="0.01" value={formData.targetAmount} onChange={handleChange} placeholder="0.00" required className="w-full rounded-xl bg-transparent px-3 py-2.5 text-gray-800 outline-none" />
                            </div>
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="goal-target-date">
                            Target date
                            <input id="goal-target-date" name="targetDate" type="date" value={formData.targetDate} onChange={handleChange} required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="goal-saved-amount">
                            Already saved
                            <div className="mt-1.5 flex items-center rounded-xl border border-gray-200 bg-white/70 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                                <span className="pl-4 text-gray-500">₹</span>
                                <input id="goal-saved-amount" name="savedAmount" type="number" min="0" step="0.01" value={formData.savedAmount} onChange={handleChange} placeholder="0.00" className="w-full rounded-xl bg-transparent px-3 py-2.5 text-gray-800 outline-none" />
                            </div>
                        </label>
                        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                            <button type="submit" className="rounded-xl bg-blue-500/90 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-600">{editingId ? "Save changes" : "Create goal"}</button>
                            <button type="button" onClick={() => { resetForm(); setFormOpen(false); }} className="rounded-xl bg-gray-100 px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200">Cancel</button>
                        </div>
                    </form>
                </article>
            )}

            <article className="overflow-hidden rounded-2xl border border-white/50 bg-white/60 shadow-sm backdrop-blur-xl">
                <div className="border-b border-gray-100 px-5 py-4 sm:px-6">
                    <h3 className="font-semibold text-gray-800">Your goals</h3>
                    <p className="mt-1 text-sm text-gray-500">{goals.length} {goals.length === 1 ? "goal" : "goals"} in your savings plan</p>
                </div>

                {sortedGoals.length === 0 ? (
                    <div className="px-5 py-12 text-center">
                        <p className="font-medium text-gray-700">No savings goals yet</p>
                        <p className="mt-1 text-sm text-gray-500">Create a goal to start tracking money you’re setting aside.</p>
                        {!formOpen && <button type="button" onClick={() => setFormOpen(true)} className="mt-4 rounded-xl bg-blue-500/90 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-600">Create your first goal</button>}
                    </div>
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {sortedGoals.map((goal) => {
                            const targetAmount = Number(goal.targetAmount) || 0;
                            const savedAmount = Number(goal.savedAmount) || 0;
                            const percentage = targetAmount ? (savedAmount / targetAmount) * 100 : 0;
                            const isComplete = percentage >= 100;
                            const timing = getGoalTiming(goal);

                            return (
                                <li key={goal.id} className="p-5 sm:p-6">
                                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h4 className="truncate text-lg font-semibold text-gray-800">{goal.name}</h4>
                                                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${timing.color}`}>{timing.label}</span>
                                            </div>
                                            <p className="mt-1 text-sm text-gray-500">Target date: {formatDate(goal.targetDate)}</p>
                                            <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
                                                <p className="font-semibold text-gray-800">{formatAmount(savedAmount)} <span className="font-normal text-gray-500">saved of {formatAmount(targetAmount)}</span></p>
                                                <p className="text-sm text-gray-500">{isComplete ? `${formatAmount(savedAmount - targetAmount)} above target` : `${formatAmount(targetAmount - savedAmount)} to go`}</p>
                                            </div>
                                            <div
                                                className="mt-2 h-2.5 overflow-hidden rounded-full bg-gray-100"
                                                role="progressbar"
                                                aria-label={`${goal.name} savings progress`}
                                                aria-valuemin="0"
                                                aria-valuemax="100"
                                                aria-valuenow={Math.min(Math.round(percentage), 100)}
                                            >
                                                <div className={`h-full rounded-full transition-all ${isComplete ? "bg-emerald-500" : "bg-blue-500"}`} style={{ width: `${Math.min(percentage, 100)}%` }} />
                                            </div>
                                            <p className="mt-1 text-right text-xs font-medium text-gray-500">{Math.floor(percentage)}% saved</p>
                                        </div>

                                        <div className="flex flex-col gap-3 lg:w-64 lg:shrink-0">
                                            <form onSubmit={(event) => handleContribution(event, goal)} className="flex gap-2">
                                                <label className="sr-only" htmlFor={`contribution-${goal.id}`}>Add savings to {goal.name}</label>
                                                <div className="flex min-w-0 flex-1 items-center rounded-xl border border-gray-200 bg-white/70 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                                                    <span className="pl-3 text-sm text-gray-500">₹</span>
                                                    <input id={`contribution-${goal.id}`} type="number" min="0.01" step="0.01" value={contributions[goal.id] || ""} onChange={(event) => setContributions((current) => ({ ...current, [goal.id]: event.target.value }))} placeholder="Add savings" required className="w-full min-w-0 rounded-xl bg-transparent px-2 py-2.5 text-sm text-gray-800 outline-none" />
                                                </div>
                                                <button type="submit" className="shrink-0 rounded-xl bg-blue-50 px-3 py-2.5 text-sm font-medium text-blue-700 transition hover:bg-blue-100">Add</button>
                                            </form>
                                            <div className="flex justify-end gap-2">
                                                <button type="button" onClick={() => handleEdit(goal)} className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200">Edit</button>
                                                <button type="button" onClick={() => handleDelete(goal)} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100">Delete</button>
                                            </div>
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </article>
            <p className="mt-3 text-xs text-gray-400">Savings goals are stored in this browser for your account.</p>
        </section>
    );
}

export default Goals;
