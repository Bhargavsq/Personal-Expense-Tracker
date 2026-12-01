import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import listPlugin from "@fullcalendar/react/list";
import interactionPlugin from "@fullcalendar/react/interaction";
import themePlugin from "@fullcalendar/react/themes/monarch";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/monarch/theme.css";
import "@fullcalendar/react/themes/monarch/palettes/blue.css";
import "./Calendar.css";
import api from "../services/api";

const LAYOUTS = [
    { label: "Month", view: "dayGridMonth", icon: "▦" },
    { label: "Week", view: "timeGridWeek", icon: "▤" },
    { label: "Agenda", view: "listMonth", icon: "☷" },
    { label: "Cards", view: "cards", icon: "▣" },
];

function dateKey(value) {
    if (!value) return "";
    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const formatMoney = (amount) => `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function Calendar() {
    const calendarRef = useRef(null);
    const [expenses, setExpenses] = useState([]);
    const [activeLayout, setActiveLayout] = useState("Month");
    const [visibleDate, setVisibleDate] = useState(() => new Date());
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState("All categories");
    const [selectedExpense, setSelectedExpense] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        api.get("/expenses")
            .then(({ data }) => setExpenses(Array.isArray(data) ? data : []))
            .catch((requestError) => setError(requestError.response?.data?.message || "Could not load your expenses."))
            .finally(() => setLoading(false));
    }, []);

    const categories = useMemo(() => ["All categories", ...new Set(expenses.map((expense) => expense.category).filter(Boolean))], [expenses]);
    const filteredExpenses = useMemo(() => {
        const term = query.trim().toLowerCase();
        return expenses.filter((expense) => {
            const matchesText = `${expense.title || ""} ${expense.description || ""} ${expense.category || ""}`.toLowerCase().includes(term);
            const matchesCategory = category === "All categories" || expense.category === category;
            return matchesText && matchesCategory && dateKey(expense.date);
        }).sort((a, b) => dateKey(a.date).localeCompare(dateKey(b.date)));
    }, [expenses, query, category]);

    const events = useMemo(() => filteredExpenses.map((expense) => ({
        id: expense._id,
        title: expense.title || expense.category || "Expense",
        start: dateKey(expense.date),
        allDay: true,
        classNames: ["expense-calendar-event"],
        extendedProps: { expense },
    })), [filteredExpenses]);

    const visibleMonthKey = `${visibleDate.getFullYear()}-${String(visibleDate.getMonth() + 1).padStart(2, "0")}`;
    const monthExpenses = filteredExpenses.filter((expense) => dateKey(expense.date).startsWith(visibleMonthKey));
    const monthTotal = monthExpenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
    const categoriesCount = new Set(monthExpenses.map((expense) => expense.category).filter(Boolean)).size;
    const calendar = () => calendarRef.current?.getApi();

    const selectLayout = (layout) => {
        setActiveLayout(layout.label);
        if (layout.view !== "cards") calendar()?.changeView(layout.view);
    };
    const navigate = (direction) => {
        if (activeLayout === "Cards") {
            setVisibleDate((current) => direction === 0 ? new Date() : new Date(current.getFullYear(), current.getMonth() + direction, 1));
        } else if (direction === 0) calendar()?.today();
        else if (direction < 0) calendar()?.prev();
        else calendar()?.next();
        setSelectedExpense(null);
    };

    const onDatesSet = (info) => {
        const centerDate = info.view.type === "dayGridMonth" || info.view.type === "listMonth"
            ? new Date(info.view.currentStart.getFullYear(), info.view.currentStart.getMonth(), 1)
            : new Date(info.start.getFullYear(), info.start.getMonth(), info.start.getDate() + 3);
        setVisibleDate(centerDate);
    };

    const ExpenseCard = ({ expense, index }) => (
        <button
            type="button"
            onClick={() => setSelectedExpense(expense)}
            key={expense._id}
            style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
            className="calendar-expense-card group w-full rounded-2xl border border-white bg-white p-4 text-left shadow-sm transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-400 sm:p-5"
        >
            <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-100 to-indigo-100 text-lg text-blue-700 transition group-hover:scale-110">{(expense.category || "E").slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0"><p className="truncate font-semibold text-gray-800">{expense.title || "Expense"}</p><p className="mt-0.5 truncate text-xs text-gray-500">{expense.category || "Uncategorized"}</p></div>
                </div>
                <span className="shrink-0 font-bold text-gray-800">{formatMoney(expense.amount)}</span>
            </div>
            {expense.description && <p className="mb-3 line-clamp-2 text-sm text-gray-500">{expense.description}</p>}
            <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-400">
                <span>{expense.date ? new Date(`${dateKey(expense.date)}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "No date"}</span>
                <span className="font-medium text-blue-600 transition group-hover:translate-x-0.5">Details →</span>
            </div>
        </button>
    );

    return (
        <main className="expense-calendar mx-auto w-full max-w-[1440px] pb-8">
            <div className="calendar-hero relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 p-5 text-white shadow-xl shadow-blue-900/10 sm:p-7 lg:p-8">
                <div className="calendar-orb calendar-orb-one" /><div className="calendar-orb calendar-orb-two" />
                <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                    <div>
                        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-blue-50 backdrop-blur"><span className="h-1.5 w-1.5 rounded-full bg-cyan-200" /> Your spending overview</div>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Expense calendar</h1>
                        <p className="mt-2 max-w-lg text-sm text-blue-100 sm:text-base">Explore your daily spending in the view that works best for you.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:min-w-80">
                        <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md"><p className="text-xs text-blue-100">This month</p><p className="mt-1 text-xl font-bold sm:text-2xl">{formatMoney(monthTotal)}</p></div>
                        <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md"><p className="text-xs text-blue-100">Transactions</p><p className="mt-1 text-xl font-bold sm:text-2xl">{monthExpenses.length}</p></div>
                    </div>
                </div>
            </div>

            {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-600">{error}</p>}

            <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_auto]">
                <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white/80 p-3 shadow-sm sm:flex-row sm:items-center sm:p-4">
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => navigate(-1)} aria-label="Previous period" className="calendar-nav-button">‹</button>
                        <button type="button" onClick={() => navigate(0)} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700">Today</button>
                        <button type="button" onClick={() => navigate(1)} aria-label="Next period" className="calendar-nav-button">›</button>
                        <span className="ml-1 hidden text-lg font-bold text-gray-800 sm:inline">{activeLayout === "Week" ? visibleDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : visibleDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
                    </div>
                    <div className="flex flex-1 flex-col gap-2 sm:ml-auto sm:flex-row">
                        <label className="relative min-w-0 flex-1 sm:max-w-xs">
                            <span className="sr-only">Search expenses</span>
                            <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">⌕</span>
                            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search expenses" className="w-full rounded-xl border border-gray-200 bg-gray-50/80 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-blue-300 focus:bg-white focus:ring-4 focus:ring-blue-50" />
                        </label>
                        <label><span className="sr-only">Filter category</span><select value={category} onChange={(event) => setCategory(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50/80 px-3 py-2.5 text-sm text-gray-600 outline-none transition focus:border-blue-300 focus:bg-white sm:w-44">{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                    </div>
                </div>
                <div className="grid grid-cols-4 gap-1 rounded-2xl border border-gray-100 bg-white p-1.5 shadow-sm">
                    {LAYOUTS.map((layout) => <button key={layout.label} type="button" onClick={() => selectLayout(layout)} aria-pressed={activeLayout === layout.label} className={`calendar-layout-button ${activeLayout === layout.label ? "calendar-layout-active" : ""}`}><span className="text-base sm:text-sm">{layout.icon}</span><span>{layout.label}</span></button>)}
                </div>
            </div>

            {activeLayout === "Cards" ? (
                <section className="rounded-2xl border border-gray-100 bg-white/70 p-4 shadow-sm sm:p-6">
                    <div className="mb-5 flex items-center justify-between"><div><h2 className="font-bold text-gray-800">Expense cards</h2><p className="mt-1 text-sm text-gray-500">{monthExpenses.length} records in {visibleDate.toLocaleDateString("en-IN", { month: "long" })}</p></div><Link to="/dashboard" className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700">Add expense</Link></div>
                    {loading ? <Loading /> : monthExpenses.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{monthExpenses.map((expense, index) => <ExpenseCard key={expense._id} expense={expense} index={index} />)}</div> : <EmptyState />}
                </section>
            ) : (
                <section className="calendar-shell rounded-2xl border border-gray-100 bg-white p-3 shadow-lg shadow-slate-900/5 sm:p-5">
                    {loading ? <Loading /> : <FullCalendar
                        ref={calendarRef}
                        plugins={[themePlugin, dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
                        initialView="dayGridMonth"
                        headerToolbar={false}
                        height="auto"
                        fixedWeekCount={false}
                        showNonCurrentDates={false}
                        dayMaxEvents={3}
                        weekends
                        events={events}
                        datesSet={onDatesSet}
                        eventClick={(info) => setSelectedExpense(info.event.extendedProps.expense)}
                        eventContent={(info) => <div className="fc-expense-content"><span className="fc-expense-title">{info.event.title}</span><span className="fc-expense-amount">{formatMoney(info.event.extendedProps.expense.amount)}</span></div>}
                        eventDidMount={(info) => { info.el.title = `${info.event.title} · ${formatMoney(info.event.extendedProps.expense.amount)} · Click for details`; }}
                        noEventsContent="No expenses match these filters"
                        dayHeaderFormat={{ weekday: "short" }}
                        dayCellClassNames={(arg) => dateKey(arg.date) === dateKey(new Date()) ? ["fc-today-soft"] : []}
                        viewClassNames="calendar-view-enter"
                    />}
                </section>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-gray-400">
                <p>Showing {filteredExpenses.length} matching expenses</p>
                <Link to="/dashboard" className="font-semibold text-blue-600 transition hover:text-blue-700">+ Add an expense</Link>
            </div>

            {selectedExpense && <div className="calendar-detail-backdrop" role="presentation" onClick={() => setSelectedExpense(null)}>
                <section role="dialog" aria-modal="true" aria-labelledby="expense-detail-title" onClick={(event) => event.stopPropagation()} className="calendar-detail-card">
                    <button
                        type="button"
                        aria-label="Close details"
                        onClick={() => setSelectedExpense(null)}
                        className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-200"
                    >
                        <span className="text-xl leading-none">×</span>
                    </button>
                    <p className="text-sm font-medium text-blue-600">{selectedExpense.category || "Expense"}</p>
                    <h2 id="expense-detail-title" className="mt-1 pr-8 text-2xl font-bold text-gray-800">{selectedExpense.title || "Expense details"}</h2>
                    <p className="mt-2 text-sm text-gray-500">{selectedExpense.date ? new Date(`${dateKey(selectedExpense.date)}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "Date not set"}</p>
                    <p className="mt-6 border-t border-gray-100 pt-5 text-3xl font-bold text-gray-800">{formatMoney(selectedExpense.amount)}</p>
                    {selectedExpense.description && <p className="mt-3 rounded-xl bg-gray-50 p-4 text-sm leading-relaxed text-gray-600">{selectedExpense.description}</p>}
                    <button type="button" onClick={() => setSelectedExpense(null)} className="mt-6 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700">Done</button>
                </section>
            </div>}
        </main>
    );
}

function EmptyState() {
    return <div className="rounded-2xl border border-dashed border-gray-200 px-5 py-16 text-center"><span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-xl text-blue-500">▦</span><p className="font-semibold text-gray-700">No expenses to show</p><p className="mt-1 text-sm text-gray-500">Try another month or change your filters.</p></div>;
}

function Loading() {
    return <div className="grid min-h-80 place-items-center"><div className="flex items-center gap-3 text-sm text-gray-500"><span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />Loading your calendar…</div></div>;
}

export default Calendar;
