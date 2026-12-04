import React, { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { downloadExcelReport, openReportPdf } from "../services/reportExport";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
});

const formatAmount = (amount) => currencyFormatter.format(Number(amount) || 0);

const getCurrentMonthValue = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const getLocalDateKey = (date) => {
    if (!date || Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const formatDateKey = (dateKey) => {
    if (!dateKey) return "";
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

function Reports() {
    const today = new Date();
    const currentYear = today.getFullYear();
    const [expenses, setExpenses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [exportMessage, setExportMessage] = useState("");
    const [reportType, setReportType] = useState("monthly");
    const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthValue);
    const [selectedYear, setSelectedYear] = useState(String(currentYear));
    const [dateFrom, setDateFrom] = useState(`${getCurrentMonthValue()}-01`);
    const [dateTo, setDateTo] = useState(getLocalDateKey(today));

    const fetchExpenses = async () => {
        try {
            const response = await api.get("/expenses");
            setExpenses(Array.isArray(response.data) ? response.data : []);
            setError("");
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not load expenses for your report.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchExpenses();
    }, []);

    const yearOptions = useMemo(() => {
        const years = new Set([String(currentYear)]);
        expenses.forEach((expense) => {
            const date = expense.date ? new Date(expense.date) : null;
            if (date && !Number.isNaN(date.getTime())) years.add(String(date.getFullYear()));
        });
        return [...years].sort((a, b) => Number(b) - Number(a));
    }, [expenses, currentYear]);

    const invalidDateRange = reportType === "custom" && (!dateFrom || !dateTo || dateFrom > dateTo);
    const rangeError = reportType === "custom"
        ? !dateFrom || !dateTo
            ? "Choose both a start date and an end date for this report."
            : dateFrom > dateTo
                ? "The start date must be on or before the end date."
                : ""
        : "";

    const reportExpenses = useMemo(() => {
        if (invalidDateRange) return [];
        return expenses.filter((expense) => {
            const date = expense.date ? new Date(expense.date) : null;
            const dateKey = getLocalDateKey(date);
            if (!dateKey) return false;
            if (reportType === "monthly") return dateKey.slice(0, 7) === selectedMonth;
            if (reportType === "yearly") return dateKey.slice(0, 4) === selectedYear;
            return dateKey >= dateFrom && dateKey <= dateTo;
        }).sort((a, b) => new Date(b.date) - new Date(a.date));
    }, [expenses, reportType, selectedMonth, selectedYear, dateFrom, dateTo, invalidDateRange]);

    const total = reportExpenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
    const average = reportExpenses.length ? total / reportExpenses.length : 0;
    const categoryReport = useMemo(() => {
        const totals = reportExpenses.reduce((result, expense) => {
            const category = expense.category?.trim() || "Uncategorized";
            if (!result[category]) result[category] = { name: category, count: 0, total: 0 };
            result[category].count += 1;
            result[category].total += Number(expense.amount) || 0;
            return result;
        }, {});

        return Object.values(totals)
            .map((category) => ({ ...category, percentage: total ? (category.total / total) * 100 : 0 }))
            .sort((a, b) => b.total - a.total);
    }, [reportExpenses, total]);

    const reportTitle = reportType === "monthly" ? "Monthly Expense Report" : reportType === "yearly" ? "Yearly Expense Report" : "Custom Date Range Report";
    const periodLabel = reportType === "monthly"
        ? new Date(`${selectedMonth}-01T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })
        : reportType === "yearly"
            ? selectedYear
            : invalidDateRange
                ? "Select a valid date range"
                : `${formatDateKey(dateFrom)} – ${formatDateKey(dateTo)}`;

    const reportData = useMemo(() => {
        const rows = reportExpenses.map((expense) => {
            const date = expense.date ? new Date(expense.date) : null;
            return {
                date: formatDateKey(getLocalDateKey(date)),
                title: expense.title || "Untitled expense",
                category: expense.category?.trim() || "Uncategorized",
                amount: Number(expense.amount) || 0,
                formattedAmount: formatAmount(expense.amount)
            };
        });
        const categories = categoryReport.map((category) => ({
            ...category,
            formattedTotal: formatAmount(category.total)
        }));
        const filenamePeriod = reportType === "monthly" ? selectedMonth : reportType === "yearly" ? selectedYear : `${dateFrom}-to-${dateTo}`;

        return {
            title: reportTitle,
            periodLabel,
            generatedAt: new Date().toLocaleString(),
            filename: `expense-report-${filenamePeriod}`,
            total,
            average,
            formattedTotal: formatAmount(total),
            formattedAverage: formatAmount(average),
            categories,
            expenses: rows
        };
    }, [reportExpenses, categoryReport, reportTitle, periodLabel, reportType, selectedMonth, selectedYear, dateFrom, dateTo, total, average]);

    const handleExcelExport = () => {
        setExportMessage("");
        try {
            downloadExcelReport(reportData);
            setExportMessage("Excel report downloaded.");
        } catch {
            setExportMessage("Could not create the Excel report.");
        }
    };

    const handlePdfExport = () => {
        setExportMessage("");
        if (openReportPdf(reportData)) {
            setExportMessage("Print dialog opened. Choose Save as PDF to download the report.");
        } else {
            setExportMessage("Allow pop-ups to open the PDF print view.");
        }
    };

    return (
        <section className="mx-auto w-full max-w-7xl">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800">Reports</h2>
                    <p className="mt-1 text-sm text-gray-500">Review spending by period and category, then export a copy.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={handlePdfExport} disabled={loading || invalidDateRange} className="rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50">Export PDF</button>
                    <button type="button" onClick={handleExcelExport} disabled={loading || invalidDateRange} className="rounded-xl bg-blue-500/90 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50">Export Excel</button>
                </div>
            </div>

            {error && (
                <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <span>{error}</span>
                    <button type="button" onClick={fetchExpenses} className="font-semibold underline underline-offset-2">Try again</button>
                </div>
            )}

            <article className="mb-6 rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl sm:p-6">
                <div className="grid gap-4 md:grid-cols-3 md:items-end">
                    <label className="text-sm font-medium text-gray-700" htmlFor="report-type">
                        Report period
                        <select id="report-type" value={reportType} onChange={(event) => { setReportType(event.target.value); setExportMessage(""); }} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
                            <option value="monthly">Monthly report</option>
                            <option value="yearly">Yearly report</option>
                            <option value="custom">Custom date range</option>
                        </select>
                    </label>

                    {reportType === "monthly" && (
                        <label className="text-sm font-medium text-gray-700" htmlFor="report-month">
                            Month
                            <input id="report-month" type="month" value={selectedMonth} onChange={(event) => { setSelectedMonth(event.target.value || getCurrentMonthValue()); setExportMessage(""); }} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                        </label>
                    )}

                    {reportType === "yearly" && (
                        <label className="text-sm font-medium text-gray-700" htmlFor="report-year">
                            Year
                            <select id="report-year" value={selectedYear} onChange={(event) => { setSelectedYear(event.target.value); setExportMessage(""); }} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
                                {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                            </select>
                        </label>
                    )}

                    {reportType === "custom" && (
                        <>
                            <label className="text-sm font-medium text-gray-700" htmlFor="report-start-date">
                                Start date
                                <input id="report-start-date" type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => { setDateFrom(event.target.value); setExportMessage(""); }} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                            </label>
                            <label className="text-sm font-medium text-gray-700 md:col-start-2" htmlFor="report-end-date">
                                End date
                                <input id="report-end-date" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => { setDateTo(event.target.value); setExportMessage(""); }} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                            </label>
                        </>
                    )}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4">
                    <div>
                        <p className="text-sm font-semibold text-gray-800">{reportTitle}</p>
                        <p className="mt-0.5 text-sm text-gray-500">{periodLabel}</p>
                    </div>
                    {exportMessage && <p role="status" className="text-sm text-gray-600">{exportMessage}</p>}
                </div>
                {rangeError && <p role="alert" className="mt-3 text-sm text-red-600">{rangeError}</p>}
            </article>

            <div className="mb-6 grid gap-4 sm:grid-cols-3">
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Transactions</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{loading ? "—" : reportExpenses.length}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Total expenses</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{loading ? "—" : formatAmount(total)}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Average transaction</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{loading ? "—" : formatAmount(average)}</p>
                </article>
            </div>

            <article className="mb-6 overflow-hidden rounded-2xl border border-white/50 bg-white/60 shadow-sm backdrop-blur-xl">
                <div className="border-b border-gray-100 px-5 py-4 sm:px-6">
                    <h3 className="font-semibold text-gray-800">Category-wise expenses</h3>
                    <p className="mt-1 text-sm text-gray-500">How each category contributes to spending for this period.</p>
                </div>
                {loading ? (
                    <p className="p-8 text-center text-sm text-gray-500">Loading report...</p>
                ) : categoryReport.length === 0 ? (
                    <p className="p-8 text-center text-sm text-gray-500">No expenses found for this period.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left">
                            <thead className="bg-gray-50/70 text-xs uppercase tracking-wide text-gray-500">
                                <tr>
                                    <th className="px-5 py-3 font-medium">Category</th>
                                    <th className="px-5 py-3 text-right font-medium">Transactions</th>
                                    <th className="px-5 py-3 text-right font-medium">Total spent</th>
                                    <th className="px-5 py-3 font-medium">Share</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {categoryReport.map((category) => (
                                    <tr key={category.name} className="text-sm">
                                        <td className="px-5 py-4 font-medium text-gray-800">{category.name}</td>
                                        <td className="px-5 py-4 text-right text-gray-600">{category.count}</td>
                                        <td className="px-5 py-4 text-right font-semibold text-gray-800">{formatAmount(category.total)}</td>
                                        <td className="px-5 py-4">
                                            <div className="flex min-w-32 items-center gap-3">
                                                <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${Math.min(category.percentage, 100)}%` }} /></div>
                                                <span className="w-12 text-right text-xs text-gray-500">{category.percentage.toFixed(1)}%</span>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </article>

            <article className="overflow-hidden rounded-2xl border border-white/50 bg-white/60 shadow-sm backdrop-blur-xl">
                <div className="border-b border-gray-100 px-5 py-4 sm:px-6">
                    <h3 className="font-semibold text-gray-800">Transactions in this report</h3>
                    <p className="mt-1 text-sm text-gray-500">{reportExpenses.length} {reportExpenses.length === 1 ? "record" : "records"} · {periodLabel}</p>
                </div>
                {loading ? (
                    <p className="p-8 text-center text-sm text-gray-500">Loading transactions...</p>
                ) : reportExpenses.length === 0 ? (
                    <p className="p-8 text-center text-sm text-gray-500">No transactions to show for this period.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[600px] text-left">
                            <thead className="bg-gray-50/70 text-xs uppercase tracking-wide text-gray-500">
                                <tr>
                                    <th className="px-5 py-3 font-medium">Date</th>
                                    <th className="px-5 py-3 font-medium">Description</th>
                                    <th className="px-5 py-3 font-medium">Category</th>
                                    <th className="px-5 py-3 text-right font-medium">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {reportExpenses.map((expense) => (
                                    <tr key={expense._id} className="text-sm hover:bg-white/50">
                                        <td className="whitespace-nowrap px-5 py-4 text-gray-500">{formatDateKey(getLocalDateKey(expense.date ? new Date(expense.date) : null))}</td>
                                        <td className="px-5 py-4 font-medium text-gray-800">{expense.title || "Untitled expense"}</td>
                                        <td className="px-5 py-4 text-gray-600">{expense.category?.trim() || "Uncategorized"}</td>
                                        <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-gray-800">{formatAmount(expense.amount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </article>
        </section>
    );
}

export default Reports;
