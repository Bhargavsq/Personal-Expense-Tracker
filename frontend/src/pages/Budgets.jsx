import React, { useEffect, useMemo, useState } from "react";
import api from "../services/api";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
});

const formatAmount = (amount) => currencyFormatter.format(Number(amount) || 0);
const normalizeCategory = (category) => category.trim().toLocaleLowerCase();

const getCurrentMonth = () => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
};

const getBudgetStorageKey = () => {
    try {
        const user = JSON.parse(localStorage.getItem("user") || "{}");
        const userId = user._id || user.id || user.email || "default";
        return `expense-tracker-budgets-${userId}`;
    } catch {
        return "expense-tracker-budgets-default";
    }
};

const readBudgetBook = (storageKey) => {
    try {
        return JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
    } catch {
        return {};
    }
};

const getMonthBudgetData = (monthData) => {
    if (!monthData || typeof monthData !== "object") return { total: 0, categories: {} };

    if (monthData.categories && typeof monthData.categories === "object") {
        return {
            total: Number(monthData.total) || 0,
            categories: monthData.categories
        };
    }

    const categories = Object.fromEntries(
        Object.entries(monthData).filter(([key, value]) => key !== "total" && Number.isFinite(Number(value)))
    );
    return { total: Number(monthData.total) || 0, categories };
};

function Budgets() {
    const storageKey = getBudgetStorageKey();
    const [expenses, setExpenses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);
    const [budgetBook, setBudgetBook] = useState(() => readBudgetBook(storageKey));
    const [monthlyBudgetInput, setMonthlyBudgetInput] = useState("");
    const [formData, setFormData] = useState({ category: "", amount: "" });
    const [editingCategory, setEditingCategory] = useState("");

    const fetchExpenses = async () => {
        try {
            const response = await api.get("/expenses");
            setExpenses(Array.isArray(response.data) ? response.data : []);
            setError("");
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not load your expenses. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchExpenses();
    }, []);

    useEffect(() => {
        localStorage.setItem(storageKey, JSON.stringify(budgetBook));
    }, [budgetBook, storageKey]);

    useEffect(() => {
        const monthData = getMonthBudgetData(budgetBook[selectedMonth]);
        setMonthlyBudgetInput(monthData.total ? String(monthData.total) : "");
    }, [selectedMonth]);

    const monthExpenses = useMemo(() => expenses.filter((expense) => {
        if (!expense.date) return false;
        const date = new Date(expense.date);
        if (Number.isNaN(date.getTime())) return false;
        const expenseMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        return expenseMonth === selectedMonth;
    }), [expenses, selectedMonth]);

    const monthlySpend = useMemo(() => monthExpenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0), [monthExpenses]);
    const spendingByCategory = useMemo(() => monthExpenses.reduce((totals, expense) => {
        const category = expense.category?.trim() || "Uncategorized";
        const key = normalizeCategory(category);
        totals[key] = (totals[key] || 0) + (Number(expense.amount) || 0);
        return totals;
    }, {}), [monthExpenses]);

    const availableCategories = useMemo(() => [...new Set(expenses.map((expense) => expense.category?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [expenses]);
    const monthData = getMonthBudgetData(budgetBook[selectedMonth]);
    const monthBudgets = monthData.categories;
    const budgetEntries = Object.entries(monthBudgets).sort(([categoryA, limitA], [categoryB, limitB]) => {
        const useA = (spendingByCategory[normalizeCategory(categoryA)] || 0) / (Number(limitA) || 1);
        const useB = (spendingByCategory[normalizeCategory(categoryB)] || 0) / (Number(limitB) || 1);
        return useB - useA;
    });
    const totalBudget = monthData.total;
    const remainingBudget = totalBudget - monthlySpend;
    const overallPercentage = totalBudget ? (monthlySpend / totalBudget) * 100 : 0;
    const monthLabel = new Date(`${selectedMonth}-01T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });

    const budgetAlerts = [];
    if (totalBudget > 0 && overallPercentage >= 80) {
        budgetAlerts.push({ id: "total-budget", category: "Total monthly budget", percentage: overallPercentage });
    }
    budgetEntries.forEach(([category, limit]) => {
        const categoryLimit = Number(limit) || 0;
        const percentage = categoryLimit ? ((spendingByCategory[normalizeCategory(category)] || 0) / categoryLimit) * 100 : 0;
        if (categoryLimit > 0 && percentage >= 80) budgetAlerts.push({ id: `category-${normalizeCategory(category)}`, category, percentage });
    });

    const handleChange = (event) => {
        setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
    };

    const resetForm = () => {
        setFormData({ category: "", amount: "" });
        setEditingCategory("");
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        const category = formData.category.trim();
        const amount = Number(formData.amount);
        if (!category || !Number.isFinite(amount) || amount <= 0) return;

        setBudgetBook((current) => {
            const monthData = getMonthBudgetData(current[selectedMonth]);
            const nextMonthBudgets = { ...monthData.categories };
            let targetCategory = category;
            if (editingCategory) {
                delete nextMonthBudgets[editingCategory];
                if (normalizeCategory(editingCategory) === normalizeCategory(category)) {
                    targetCategory = editingCategory;
                }
            }
            const existingCategory = Object.keys(nextMonthBudgets).find((name) => normalizeCategory(name) === normalizeCategory(category));
            if (existingCategory) targetCategory = existingCategory;
            nextMonthBudgets[targetCategory] = amount;
            return { ...current, [selectedMonth]: { ...monthData, categories: nextMonthBudgets } };
        });
        resetForm();
    };

    const handleMonthlyBudgetSubmit = (event) => {
        event.preventDefault();
        const amount = Number(monthlyBudgetInput);
        if (!Number.isFinite(amount) || amount <= 0) return;

        setBudgetBook((current) => ({
            ...current,
            [selectedMonth]: {
                ...getMonthBudgetData(current[selectedMonth]),
                total: amount
            }
        }));
    };

    const handleEdit = (category, amount) => {
        setEditingCategory(category);
        setFormData({ category, amount: String(amount) });
    };

    const handleDelete = (category) => {
        setBudgetBook((current) => {
            const monthData = getMonthBudgetData(current[selectedMonth]);
            const nextMonthBudgets = { ...monthData.categories };
            delete nextMonthBudgets[category];
            return { ...current, [selectedMonth]: { ...monthData, categories: nextMonthBudgets } };
        });
        if (editingCategory === category) resetForm();
    };

    return (
        <section className="mx-auto w-full max-w-7xl">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800">Budgets</h2>
                    <p className="mt-1 text-sm text-gray-500">Set monthly spending limits and keep each category on track.</p>
                </div>
                <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-700">
                    Budget month
                    <input
                        type="month"
                        value={selectedMonth}
                        onChange={(event) => {
                            setSelectedMonth(event.target.value || getCurrentMonth());
                            resetForm();
                        }}
                        className="rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    />
                </label>
            </div>

            {error && (
                <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <span>{error}</span>
                    <button type="button" onClick={fetchExpenses} className="font-semibold underline underline-offset-2">Try again</button>
                </div>
            )}

            <div className="mb-6 grid gap-4 sm:grid-cols-3">
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Monthly total budget</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{totalBudget > 0 ? formatAmount(totalBudget) : "Not set"}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Total spent in {monthLabel}</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{loading ? "—" : formatAmount(monthlySpend)}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">{totalBudget > 0 && remainingBudget < 0 ? "Over budget" : "Budget remaining"}</p>
                    <p className={`mt-1 text-2xl font-bold ${totalBudget > 0 && remainingBudget < 0 ? "text-red-600" : "text-gray-800"}`}>
                        {totalBudget <= 0 ? "Set a total budget" : `${formatAmount(Math.abs(remainingBudget))}${remainingBudget < 0 ? " over" : " left"}`}
                    </p>
                </article>
            </div>

            {budgetAlerts.length > 0 && (
                <div
                    role={budgetAlerts.some((alert) => alert.percentage >= 100) ? "alert" : "status"}
                    aria-live="polite"
                    className={`mb-5 rounded-2xl border px-5 py-4 ${budgetAlerts.some((alert) => alert.percentage >= 100) ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}
                >
                    <h3 className="font-semibold">
                        {budgetAlerts.some((alert) => alert.percentage >= 100) ? "Budget limit reached" : "Budget alert: 80% reached"}
                    </h3>
                    <ul className="mt-2 space-y-1 text-sm">
                        {budgetAlerts.map((alert) => (
                            <li key={alert.id}>
                                <span className="font-medium">{alert.category}</span> is at {alert.percentage.toFixed(1)}% of its limit.
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {totalBudget > 0 && (
                <article className="mb-5 rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="font-semibold text-gray-800">Monthly total budget progress</h3>
                            <p className="mt-1 text-sm text-gray-500">{formatAmount(monthlySpend)} spent of {formatAmount(totalBudget)}</p>
                        </div>
                        <p className={`text-sm font-semibold ${remainingBudget < 0 ? "text-red-600" : "text-gray-700"}`}>
                            {remainingBudget < 0 ? `${formatAmount(Math.abs(remainingBudget))} over budget` : `${formatAmount(remainingBudget)} remaining`}
                        </p>
                    </div>
                    <div
                        className="mt-4 h-2.5 overflow-hidden rounded-full bg-gray-100"
                        role="progressbar"
                        aria-label="Monthly total budget used"
                        aria-valuemin="0"
                        aria-valuemax="100"
                        aria-valuenow={Math.min(Math.round(overallPercentage), 100)}
                    >
                        <div
                            className={`h-full rounded-full transition-all ${overallPercentage >= 100 ? "bg-red-500" : overallPercentage >= 80 ? "bg-amber-500" : "bg-blue-500"}`}
                            style={{ width: `${Math.min(overallPercentage, 100)}%` }}
                        />
                    </div>
                    <p className={`mt-2 text-right text-xs font-medium ${overallPercentage >= 100 ? "text-red-600" : overallPercentage >= 80 ? "text-amber-700" : "text-gray-500"}`}>
                        {Math.floor(overallPercentage)}% used
                    </p>
                </article>
            )}

            <div className="grid items-start gap-5 lg:grid-cols-4">
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl sm:p-6">
                    <h3 className="font-semibold text-gray-800">Monthly total limit</h3>
                    <p className="mt-1 text-sm text-gray-500">Set a limit for all spending in {monthLabel}.</p>
                    <form onSubmit={handleMonthlyBudgetSubmit} className="mt-5 space-y-4">
                        <label className="block text-sm font-medium text-gray-700" htmlFor="monthly-budget-amount">
                            Total monthly budget
                            <div className="mt-1.5 flex items-center rounded-xl border border-gray-200 bg-white/70 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                                <span className="pl-4 text-gray-500">₹</span>
                                <input
                                    id="monthly-budget-amount"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={monthlyBudgetInput}
                                    onChange={(event) => setMonthlyBudgetInput(event.target.value)}
                                    placeholder="0.00"
                                    required
                                    className="w-full rounded-xl bg-transparent px-3 py-2.5 text-gray-800 outline-none"
                                />
                            </div>
                        </label>
                        <button type="submit" className="rounded-xl bg-blue-500/90 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-600">
                            {totalBudget > 0 ? "Save total budget" : "Set total budget"}
                        </button>
                    </form>
                </article>

                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl lg:col-span-1 sm:p-6">
                    <h3 className="font-semibold text-gray-800">{editingCategory ? "Edit budget" : "Add a category budget"}</h3>
                    <p className="mt-1 text-sm text-gray-500">Choose a category and set its limit for {monthLabel}.</p>
                    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                        <label className="block text-sm font-medium text-gray-700" htmlFor="budget-category">
                            Category
                            <input
                                id="budget-category"
                                name="category"
                                value={formData.category}
                                onChange={handleChange}
                                list="budget-category-options"
                                placeholder="e.g. Food"
                                required
                                className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                            />
                            <datalist id="budget-category-options">
                                {availableCategories.map((category) => <option key={category} value={category} />)}
                            </datalist>
                        </label>
                        <label className="block text-sm font-medium text-gray-700" htmlFor="budget-amount">
                            Monthly limit
                            <div className="mt-1.5 flex items-center rounded-xl border border-gray-200 bg-white/70 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                                <span className="pl-4 text-gray-500">₹</span>
                                <input
                                    id="budget-amount"
                                    name="amount"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={formData.amount}
                                    onChange={handleChange}
                                    placeholder="0.00"
                                    required
                                    className="w-full rounded-xl bg-transparent px-3 py-2.5 text-gray-800 outline-none"
                                />
                            </div>
                        </label>
                        <div className="flex flex-wrap gap-3">
                            <button type="submit" className="rounded-xl bg-blue-500/90 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-600">
                                {editingCategory ? "Save changes" : "Add budget"}
                            </button>
                            {editingCategory && (
                                <button type="button" onClick={resetForm} className="rounded-xl bg-gray-100 px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200">
                                    Cancel
                                </button>
                            )}
                        </div>
                    </form>
                </article>

                <article className="overflow-hidden rounded-2xl border border-white/50 bg-white/60 shadow-sm backdrop-blur-xl lg:col-span-2">
                    <div className="border-b border-gray-100 px-5 py-4 sm:px-6">
                        <h3 className="font-semibold text-gray-800">Category budgets</h3>
                        <p className="mt-1 text-sm text-gray-500">{budgetEntries.length} {budgetEntries.length === 1 ? "category" : "categories"} for {monthLabel}</p>
                    </div>
                    {loading ? (
                        <p className="p-8 text-center text-sm text-gray-500">Loading budget progress...</p>
                    ) : budgetEntries.length === 0 ? (
                        <div className="px-5 py-12 text-center">
                            <p className="font-medium text-gray-700">No budgets set for this month</p>
                            <p className="mt-1 text-sm text-gray-500">Add a category budget to start tracking your spending.</p>
                        </div>
                    ) : (
                        <ul className="divide-y divide-gray-100">
                            {budgetEntries.map(([category, limit]) => {
                                const amount = Number(limit) || 0;
                                const spent = spendingByCategory[normalizeCategory(category)] || 0;
                                const percentage = amount ? (spent / amount) * 100 : 0;
                                const isOverBudget = spent > amount;
                                const isLimitReached = spent >= amount;
                                const progressColor = isLimitReached ? "bg-red-500" : percentage >= 80 ? "bg-amber-500" : "bg-blue-500";

                                return (
                                    <li key={category} className="p-5 sm:px-6">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <h4 className="font-medium text-gray-800">{category}</h4>
                                                <p className="mt-1 text-sm text-gray-500">
                                                    {formatAmount(spent)} spent of {formatAmount(amount)}
                                                    <span className={`ml-2 font-medium ${isOverBudget ? "text-red-600" : "text-gray-600"}`}>
                                                        {isOverBudget ? `${formatAmount(spent - amount)} over` : `${formatAmount(amount - spent)} remaining`}
                                                    </span>
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button type="button" onClick={() => handleEdit(category, amount)} className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 transition hover:bg-blue-100">Edit</button>
                                                <button type="button" onClick={() => handleDelete(category)} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100">Delete</button>
                                            </div>
                                        </div>
                                        <div
                                            className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100"
                                            role="progressbar"
                                            aria-label={`${category} budget used`}
                                            aria-valuemin="0"
                                            aria-valuemax="100"
                                            aria-valuenow={Math.min(Math.round(percentage), 100)}
                                        >
                                            <div className={`h-full rounded-full transition-all ${progressColor}`} style={{ width: `${Math.min(percentage, 100)}%` }} />
                                        </div>
                                        <p className={`mt-2 text-right text-xs font-medium ${isLimitReached ? "text-red-600" : percentage >= 80 ? "text-amber-700" : "text-gray-500"}`}>
                                            {Math.floor(percentage)}% used
                                        </p>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </article>
            </div>
        </section>
    );
}

export default Budgets;
