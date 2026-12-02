import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
});

const compactCurrencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1
});

const formatAmount = (amount) => currencyFormatter.format(Number(amount) || 0);
const expenseDate = (expense) => {
    const date = expense?.date ? new Date(expense.date) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
};

function Dashboard() {
    const [expenses, setExpenses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [managerOpen, setManagerOpen] = useState(false);
    const [formData, setFormData] = useState({
        title: "",
        description: "",
        amount: "",
        category: "",
        date: ""
    });
    const [editingId, setEditingId] = useState(null);
    const [message, setMessage] = useState("");
    const [search, setSearch] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("All");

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

    const now = new Date();
    const monthLabel = now.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const dashboardData = useMemo(() => {
        const current = new Date();
        const monthStart = new Date(current.getFullYear(), current.getMonth(), 1);
        const nextMonthStart = new Date(current.getFullYear(), current.getMonth() + 1, 1);
        const monthlyExpenses = expenses.filter((expense) => {
            const date = expenseDate(expense);
            return date && date >= monthStart && date < nextMonthStart;
        });

        const monthlyTotal = monthlyExpenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
        const categoryTotals = monthlyExpenses.reduce((totals, expense) => {
            const category = expense.category?.trim() || "Uncategorized";
            totals[category] = (totals[category] || 0) + (Number(expense.amount) || 0);
            return totals;
        }, {});
        const categories = Object.entries(categoryTotals)
            .map(([name, total]) => ({ name, total }))
            .sort((a, b) => b.total - a.total);

        const monthTotals = new Map();
        expenses.forEach((expense) => {
            const date = expenseDate(expense);
            if (!date) return;
            const key = `${date.getFullYear()}-${date.getMonth()}`;
            monthTotals.set(key, (monthTotals.get(key) || 0) + (Number(expense.amount) || 0));
        });

        const months = Array.from({ length: 6 }, (_, index) => {
            const date = new Date(current.getFullYear(), current.getMonth() - 5 + index, 1);
            const key = `${date.getFullYear()}-${date.getMonth()}`;
            return {
                key,
                label: date.toLocaleDateString(undefined, { month: "short" }),
                total: monthTotals.get(key) || 0,
                current: index === 5
            };
        });

        const recent = [...expenses]
            .sort((a, b) => (expenseDate(b)?.getTime() || 0) - (expenseDate(a)?.getTime() || 0))
            .slice(0, 5);

        return {
            monthlyExpenses,
            monthlyTotal,
            categories,
            months,
            recent,
            chartMaximum: Math.max(...months.map((month) => month.total), 0)
        };
    }, [expenses]);

    const categories = useMemo(
        () => ["All", ...new Set(expenses.map((expense) => expense.category).filter(Boolean))],
        [expenses]
    );

    const filteredExpenses = useMemo(() => {
        const query = search.trim().toLowerCase();
        return expenses.filter((expense) => {
            const matchesSearch = `${expense.title || ""} ${expense.description || ""}`.toLowerCase().includes(query);
            const matchesCategory = categoryFilter === "All" || expense.category === categoryFilter;
            return matchesSearch && matchesCategory;
        }).sort((a, b) => (expenseDate(b)?.getTime() || 0) - (expenseDate(a)?.getTime() || 0));
    }, [expenses, search, categoryFilter]);

    const handleChange = (event) => {
        setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
    };

    const resetForm = () => {
        setFormData({ title: "", description: "", amount: "", category: "", date: "" });
        setEditingId(null);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setMessage("");
        try {
            const data = { ...formData, amount: Number(formData.amount) };
            if (editingId) {
                await api.put(`/expenses/${editingId}`, data);
                setMessage("Expense updated successfully.");
            } else {
                await api.post("/expenses", data);
                setMessage("Expense added successfully.");
            }
            resetForm();
            await fetchExpenses();
        } catch (requestError) {
            setMessage(requestError.response?.data?.message || "Could not save this expense.");
        }
    };

    const handleEdit = (expense) => {
        setEditingId(expense._id);
        setFormData({
            title: expense.title || "",
            description: expense.description || "",
            amount: expense.amount ?? "",
            category: expense.category || "",
            date: expense.date ? new Date(expense.date).toISOString().slice(0, 10) : ""
        });
        setMessage("");
        setManagerOpen(true);
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Are you sure you want to delete this expense?")) return;
        try {
            await api.delete(`/expenses/${id}`);
            setMessage("Expense deleted successfully.");
            await fetchExpenses();
        } catch (requestError) {
            setMessage(requestError.response?.data?.message || "Could not delete this expense.");
        }
    };

    const maximumCategoryTotal = Math.max(...dashboardData.categories.map((category) => category.total), 0);

    return (
        <section className="mx-auto w-full max-w-7xl">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100">Dashboard</h2>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">A quick look at your spending for {monthLabel}.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                    <Link
                        to="/transactions"
                        className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-white dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                    >
                        All transactions
                    </Link>
                    <button
                        type="button"
                        onClick={() => setManagerOpen(true)}
                        className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
                    >
                        Add expense
                    </button>
                </div>
            </div>

            {error && (
                <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <span>{error}</span>
                    <button type="button" onClick={fetchExpenses} className="font-semibold underline underline-offset-2">Try again</button>
                </div>
            )}

            <div className="mb-5 grid gap-4 sm:grid-cols-2">
                <article className="rounded-2xl bg-blue-600 p-5 text-white shadow-sm sm:p-6">
                    <p className="text-sm font-medium text-blue-100">Total expenses this month</p>
                    <p className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                        {loading ? "—" : formatAmount(dashboardData.monthlyTotal)}
                    </p>
                    <p className="mt-2 text-sm text-blue-100">{monthLabel}</p>
                </article>
                <article className="rounded-2xl border border-white/60 bg-white/70 p-5 shadow-sm backdrop-blur-xl dark:border-gray-700 dark:bg-gray-800/80 sm:p-6">
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Transactions this month</p>
                    <p className="mt-2 text-3xl font-bold tracking-tight text-gray-800 dark:text-gray-100 sm:text-4xl">
                        {loading ? "—" : dashboardData.monthlyExpenses.length}
                    </p>
                    <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Across all spending categories</p>
                </article>
            </div>

            <div className="mb-5 grid gap-5 lg:grid-cols-5">
                <article className="rounded-2xl border border-white/60 bg-white/70 p-5 shadow-sm backdrop-blur-xl dark:border-gray-700 dark:bg-gray-800/80 lg:col-span-3 sm:p-6">
                    <div className="mb-5">
                        <h3 className="font-semibold text-gray-800 dark:text-gray-100">Monthly expenses</h3>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Your spending over the last six months</p>
                    </div>
                    {loading ? (
                        <div className="flex h-52 items-center justify-center text-sm text-gray-500">Loading chart...</div>
                    ) : (
                        <div className="relative h-52 px-1 pt-2" role="img" aria-label={`Monthly expenses for the last six months. Highest month: ${formatAmount(dashboardData.chartMaximum)}.`}>
                            <div aria-hidden="true" className="absolute inset-x-0 bottom-8 top-2 flex flex-col justify-between">
                                <span className="border-t border-dashed border-gray-200 dark:border-gray-700" />
                                <span className="border-t border-dashed border-gray-200 dark:border-gray-700" />
                                <span className="border-t border-dashed border-gray-200 dark:border-gray-700" />
                                <span className="border-t border-gray-200 dark:border-gray-700" />
                            </div>
                            <div className="relative flex h-full items-end justify-around gap-2">
                                {dashboardData.months.map((month) => {
                                    const height = dashboardData.chartMaximum ? (month.total / dashboardData.chartMaximum) * 100 : 0;
                                    return (
                                        <div key={month.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                                            <span className="max-w-full truncate text-[10px] text-gray-500 dark:text-gray-400 sm:text-xs" title={formatAmount(month.total)}>
                                                {compactCurrencyFormatter.format(month.total)}
                                            </span>
                                            <div className="flex h-[calc(100%-2rem)] w-full items-end justify-center">
                                                <div
                                                    title={`${month.label}: ${formatAmount(month.total)}`}
                                                    aria-label={`${month.label}: ${formatAmount(month.total)}`}
                                                    className={`w-full max-w-12 rounded-t-md transition-all ${month.current ? "bg-blue-600" : "bg-blue-200 dark:bg-blue-900"}`}
                                                    style={{ height: `${Math.max(height, month.total > 0 ? 4 : 0)}%` }}
                                                />
                                            </div>
                                            <span className={`text-xs ${month.current ? "font-semibold text-blue-700 dark:text-blue-300" : "text-gray-500 dark:text-gray-400"}`}>{month.label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </article>

                <article className="rounded-2xl border border-white/60 bg-white/70 p-5 shadow-sm backdrop-blur-xl dark:border-gray-700 dark:bg-gray-800/80 lg:col-span-2 sm:p-6">
                    <div className="mb-5">
                        <h3 className="font-semibold text-gray-800 dark:text-gray-100">Spending by category</h3>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">This month</p>
                    </div>
                    {loading ? (
                        <p className="py-8 text-center text-sm text-gray-500">Loading categories...</p>
                    ) : dashboardData.categories.length === 0 ? (
                        <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">No expenses recorded this month.</p>
                    ) : (
                        <ul className="space-y-4">
                            {dashboardData.categories.map((category) => (
                                <li key={category.name}>
                                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                                        <span className="truncate font-medium text-gray-700 dark:text-gray-200">{category.name}</span>
                                        <span className="shrink-0 text-gray-600 dark:text-gray-300">{formatAmount(category.total)}</span>
                                    </div>
                                    <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                                        <div className="h-full rounded-full bg-blue-500" style={{ width: `${maximumCategoryTotal ? (category.total / maximumCategoryTotal) * 100 : 0}%` }} />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </article>
            </div>

            <article className="mb-6 overflow-hidden rounded-2xl border border-white/60 bg-white/70 shadow-sm backdrop-blur-xl dark:border-gray-700 dark:bg-gray-800/80">
                <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-700 sm:px-6">
                    <div>
                        <h3 className="font-semibold text-gray-800 dark:text-gray-100">Recent transactions</h3>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Your five latest expenses</p>
                    </div>
                    <Link to="/transactions" className="shrink-0 text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">View all</Link>
                </div>
                {loading ? (
                    <p className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">Loading transactions...</p>
                ) : dashboardData.recent.length === 0 ? (
                    <div className="px-5 py-10 text-center">
                        <p className="font-medium text-gray-700 dark:text-gray-200">No transactions yet</p>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Add an expense to see it in your overview.</p>
                    </div>
                ) : (
                    <>
                        <div className="divide-y divide-gray-100 dark:divide-gray-700 md:hidden">
                            {dashboardData.recent.map((expense) => (
                                <div key={expense._id} className="flex items-center justify-between gap-3 px-5 py-4">
                                    <div className="min-w-0">
                                        <p className="truncate font-medium text-gray-800 dark:text-gray-100">{expense.title || "Untitled expense"}</p>
                                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                            {expense.category || "Uncategorized"} · {expenseDate(expense)?.toLocaleDateString() || "No date"}
                                        </p>
                                    </div>
                                    <p className="shrink-0 text-sm font-semibold text-gray-800 dark:text-gray-100">{formatAmount(expense.amount)}</p>
                                </div>
                            ))}
                        </div>
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full min-w-[560px] text-left">
                                <thead className="bg-gray-50/70 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-900/40 dark:text-gray-400">
                                    <tr>
                                        <th className="px-6 py-3 font-medium">Description</th>
                                        <th className="px-6 py-3 font-medium">Category</th>
                                        <th className="px-6 py-3 font-medium">Date</th>
                                        <th className="px-6 py-3 text-right font-medium">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                    {dashboardData.recent.map((expense) => (
                                        <tr key={expense._id} className="text-sm">
                                            <td className="px-6 py-4 font-medium text-gray-800 dark:text-gray-100">{expense.title || "Untitled expense"}</td>
                                            <td className="px-6 py-4 text-gray-600 dark:text-gray-300">{expense.category || "Uncategorized"}</td>
                                            <td className="px-6 py-4 text-gray-500 dark:text-gray-400">{expenseDate(expense)?.toLocaleDateString() || "No date"}</td>
                                            <td className="px-6 py-4 text-right font-semibold text-gray-800 dark:text-gray-100">{formatAmount(expense.amount)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </article>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-semibold text-gray-800 dark:text-gray-100">Expense manager</h3>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Add, edit, or remove recorded expenses.</p>
                </div>
                <button
                    type="button"
                    onClick={() => setManagerOpen((open) => !open)}
                    aria-expanded={managerOpen}
                    className="rounded-xl border border-gray-200 bg-white/70 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-white dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                    {managerOpen ? "Hide manager" : "Open manager"}
                </button>
            </div>

            {managerOpen && (
                <div className="space-y-5">
                    <article className="rounded-2xl border border-white/60 bg-white/70 p-5 shadow-sm backdrop-blur-xl dark:border-gray-700 dark:bg-gray-800/80 sm:p-6">
                        <h3 className="mb-5 font-semibold text-gray-800 dark:text-gray-100">{editingId ? "Edit expense" : "Add expense"}</h3>
                        <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                Title
                                <input name="title" value={formData.title} onChange={handleChange} placeholder="e.g. Dinner" required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100" />
                            </label>
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                Amount
                                <input name="amount" type="number" min="0" step="0.01" value={formData.amount} onChange={handleChange} placeholder="e.g. 500" required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100" />
                            </label>
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                Category
                                <input name="category" value={formData.category} onChange={handleChange} placeholder="e.g. Food" required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100" />
                            </label>
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                Date
                                <input name="date" type="date" value={formData.date} onChange={handleChange} required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100" />
                            </label>
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300 md:col-span-2">
                                Description <span className="font-normal text-gray-400">(optional)</span>
                                <textarea name="description" value={formData.description} onChange={handleChange} rows="2" placeholder="Add a note..." className="mt-1.5 w-full resize-y rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100" />
                            </label>
                            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                                <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700">{editingId ? "Save changes" : "Add expense"}</button>
                                {editingId && <button type="button" onClick={() => { resetForm(); setMessage(""); }} className="rounded-xl bg-gray-100 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-200">Cancel edit</button>}
                                {message && <p role="status" className="text-sm text-gray-600 dark:text-gray-300">{message}</p>}
                            </div>
                        </form>
                    </article>

                    <article className="overflow-hidden rounded-2xl border border-white/60 bg-white/70 shadow-sm backdrop-blur-xl dark:border-gray-700 dark:bg-gray-800/80">
                        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                            <h3 className="font-semibold text-gray-800 dark:text-gray-100">All expenses</h3>
                            <div className="flex flex-col gap-3 sm:flex-row">
                                <label className="sr-only" htmlFor="dashboard-expense-search">Search expenses</label>
                                <input id="dashboard-expense-search" type="search" placeholder="Search expenses..." value={search} onChange={(event) => setSearch(event.target.value)} className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-800 outline-none focus:border-blue-400 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100" />
                                <label className="sr-only" htmlFor="dashboard-category-filter">Filter expenses by category</label>
                                <select id="dashboard-category-filter" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-400 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100">
                                    {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                                </select>
                            </div>
                        </div>
                        {loading ? (
                            <p className="p-8 text-center text-sm text-gray-500">Loading expenses...</p>
                        ) : filteredExpenses.length === 0 ? (
                            <p className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">No matching expenses found.</p>
                        ) : (
                            <div className="divide-y divide-gray-100 dark:divide-gray-700">
                                {filteredExpenses.map((expense) => (
                                    <div key={expense._id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                                        <div className="min-w-0">
                                            <p className="truncate font-medium text-gray-800 dark:text-gray-100">{expense.title}</p>
                                            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                                                {expense.category || "Uncategorized"} · {expenseDate(expense)?.toLocaleDateString() || "No date"}
                                                {expense.description ? ` · ${expense.description}` : ""}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                                            <span className="font-semibold text-gray-800 dark:text-gray-100">{formatAmount(expense.amount)}</span>
                                            <div className="flex gap-2">
                                                <button type="button" onClick={() => handleEdit(expense)} className="rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-200">Edit</button>
                                                <button type="button" onClick={() => handleDelete(expense._id)} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-300">Delete</button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </article>
                </div>
            )}
        </section>
    );
}

export default Dashboard;
