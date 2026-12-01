import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

function Transactions() {
    const [transactions, setTransactions] = useState([]);
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("All categories");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const fetchTransactions = async () => {
            try {
                const response = await api.get("/expenses");
                setTransactions(Array.isArray(response.data) ? response.data : []);
            } catch (requestError) {
                setError(requestError.response?.data?.message || "Could not load transactions. Please try again.");
            } finally {
                setLoading(false);
            }
        };

        fetchTransactions();
    }, []);

    const categories = useMemo(
        () => ["All categories", ...new Set(transactions.map((item) => item.category).filter(Boolean))],
        [transactions]
    );

    const filteredTransactions = useMemo(() => {
        const query = search.trim().toLowerCase();
        return transactions.filter((item) => {
            const matchesSearch = `${item.title || ""} ${item.description || ""} ${item.category || ""}`
                .toLowerCase()
                .includes(query);
            return matchesSearch && (category === "All categories" || item.category === category);
        }).sort((a, b) => new Date(b.date) - new Date(a.date));
    }, [transactions, search, category]);

    const total = filteredTransactions.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const formatAmount = (amount) => `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

    return (
        <section className="mx-auto w-full max-w-6xl">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800">Transactions</h2>
                    <p className="mt-1 text-sm text-gray-500">Review and find your recorded expenses.</p>
                </div>
                <Link
                    to="/dashboard"
                    className="inline-flex w-fit items-center justify-center rounded-xl bg-blue-500/90 px-4 py-2.5 font-medium text-white shadow-sm transition hover:bg-blue-600"
                >
                    Add expense
                </Link>
            </div>

            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Matching transactions</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{filteredTransactions.length}</p>
                </div>
                <div className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Total shown</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{formatAmount(total)}</p>
                </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/50 bg-white/60 shadow-lg backdrop-blur-xl">
                <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <h3 className="font-semibold text-gray-800">All transactions</h3>
                    <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                        <label className="sr-only" htmlFor="transaction-search">Search transactions</label>
                        <input
                            id="transaction-search"
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search transactions..."
                            className="w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-64"
                        />
                        <label className="sr-only" htmlFor="transaction-category">Filter by category</label>
                        <select
                            id="transaction-category"
                            value={category}
                            onChange={(event) => setCategory(event.target.value)}
                            className="w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-48"
                        >
                            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </div>
                </div>

                {error ? (
                    <p role="alert" className="p-8 text-center text-sm text-red-600">{error}</p>
                ) : loading ? (
                    <p className="p-8 text-center text-sm text-gray-500">Loading transactions...</p>
                ) : filteredTransactions.length === 0 ? (
                    <div className="px-5 py-12 text-center">
                        <p className="font-medium text-gray-700">No transactions found</p>
                        <p className="mt-1 text-sm text-gray-500">
                            {transactions.length ? "Try changing your search or category filter." : "Add an expense from your dashboard to see it here."}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="divide-y divide-gray-100 md:hidden">
                            {filteredTransactions.map((item) => (
                                <article key={item._id} className="p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate font-semibold text-gray-800">{item.title || "Untitled expense"}</p>
                                            <p className="mt-1 text-sm text-gray-500">{item.category || "Uncategorized"}</p>
                                        </div>
                                        <p className="shrink-0 font-semibold text-gray-800">{formatAmount(item.amount)}</p>
                                    </div>
                                    <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-gray-500">
                                        <span>{item.date ? new Date(item.date).toLocaleDateString() : "No date"}</span>
                                        {item.description && <span className="max-w-[65%] truncate">{item.description}</span>}
                                    </div>
                                </article>
                            ))}
                        </div>
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full min-w-[600px] text-left">
                                <thead className="bg-gray-50/70 text-xs uppercase tracking-wide text-gray-500">
                                    <tr>
                                        <th className="px-5 py-3 font-medium">Description</th>
                                        <th className="px-5 py-3 font-medium">Category</th>
                                        <th className="px-5 py-3 font-medium">Date</th>
                                        <th className="px-5 py-3 text-right font-medium">Amount</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {filteredTransactions.map((item) => (
                                        <tr key={item._id} className="text-sm hover:bg-white/50">
                                            <td className="px-5 py-4">
                                                <p className="font-medium text-gray-800">{item.title || "Untitled expense"}</p>
                                                {item.description && <p className="mt-0.5 max-w-md truncate text-xs text-gray-500">{item.description}</p>}
                                            </td>
                                            <td className="px-5 py-4 text-gray-600">{item.category || "Uncategorized"}</td>
                                            <td className="px-5 py-4 text-gray-500">{item.date ? new Date(item.date).toLocaleDateString() : "—"}</td>
                                            <td className="px-5 py-4 text-right font-semibold text-gray-800">{formatAmount(item.amount)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>
        </section>
    );
}

export default Transactions;
