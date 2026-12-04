import React, { useEffect, useMemo, useState } from "react";

const DATABASE_NAME = "personal-expense-tracker-bills";
const STORE_NAME = "bills";
const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
});

const databasePromises = new Map();

const getUserDatabaseName = () => {
    try {
        const user = JSON.parse(localStorage.getItem("user") || "{}");
        const identity = user._id || user.id || user.email || "local";
        return `${DATABASE_NAME}-${encodeURIComponent(identity)}`;
    } catch {
        return `${DATABASE_NAME}-local`;
    }
};

const formatAmount = (amount) => currencyFormatter.format(Number(amount) || 0);

const getLocalDateInputValue = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const parseLocalDate = (value) => {
    if (!value) return null;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
};

const formatDate = (value) => {
    const date = parseLocalDate(value);
    return date ? date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "No date";
};

const openBillsDatabase = () => {
    if (!globalThis.indexedDB) {
        return Promise.reject(new Error("This browser does not support local bill storage."));
    }

    const databaseName = getUserDatabaseName();
    if (!databasePromises.has(databaseName)) {
        const databasePromise = new Promise((resolve, reject) => {
            const request = globalThis.indexedDB.open(databaseName, 1);
            request.onupgradeneeded = () => {
                if (!request.result.objectStoreNames.contains(STORE_NAME)) {
                    request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error("Could not open bill storage."));
            request.onblocked = () => reject(new Error("Bill storage is busy. Close other app tabs and try again."));
        }).catch((storageError) => {
            databasePromises.delete(databaseName);
            throw storageError;
        });
        databasePromises.set(databaseName, databasePromise);
    }

    return databasePromises.get(databaseName);
};

const runStoreRequest = async (mode, makeRequest) => {
    const database = await openBillsDatabase();
    return new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, mode);
        const request = makeRequest(transaction.objectStore(STORE_NAME));
        let result;

        request.onsuccess = () => { result = request.result; };
        request.onerror = () => reject(request.error || new Error("Could not access bill storage."));
        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => reject(transaction.error || new Error("Could not save bill details."));
        transaction.onabort = () => reject(transaction.error || new Error("Bill storage operation was cancelled."));
    });
};

const readBills = () => runStoreRequest("readonly", (store) => store.getAll());
const saveBill = (bill) => runStoreRequest("readwrite", (store) => store.put(bill));
const removeBill = (id) => runStoreRequest("readwrite", (store) => store.delete(id));

const createId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const getDueInfo = (bill, todayValue = getLocalDateInputValue()) => {
    if (bill.status === "paid" || !bill.dueDate) return null;
    const dueDate = parseLocalDate(bill.dueDate);
    const today = parseLocalDate(todayValue);
    if (!dueDate || !today) return null;

    const daysUntilDue = Math.round((dueDate.getTime() - today.getTime()) / 86400000);
    if (daysUntilDue < 0) return { kind: "overdue", label: `Overdue by ${Math.abs(daysUntilDue)} ${Math.abs(daysUntilDue) === 1 ? "day" : "days"}` };
    if (daysUntilDue === 0) return { kind: "today", label: "Due today" };
    if (daysUntilDue <= 7) return { kind: "soon", label: `Due in ${daysUntilDue} ${daysUntilDue === 1 ? "day" : "days"}` };
    return null;
};

function BillAttachment({ file, fileName, fileType }) {
    const [url, setUrl] = useState("");

    useEffect(() => {
        if (!file) {
            setUrl("");
            return undefined;
        }

        const objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [file]);

    if (!file || !url) {
        return <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-xs font-semibold text-gray-500">No file</span>;
    }

    const isImage = fileType?.startsWith("image/");
    return (
        <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${fileName}`} className="block shrink-0">
            {isImage ? (
                <img src={url} alt={fileName} className="h-12 w-12 rounded-xl border border-gray-200 object-cover" />
            ) : (
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-xs font-bold text-blue-700">PDF</span>
            )}
        </a>
    );
}

function Bills() {
    const [bills, setBills] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [formError, setFormError] = useState("");
    const [formOpen, setFormOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [selectedFile, setSelectedFile] = useState(null);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [categoryFilter, setCategoryFilter] = useState("all");
    const [formData, setFormData] = useState({
        name: "",
        category: "",
        amount: "",
        billDate: getLocalDateInputValue(),
        dueDate: "",
        status: "unpaid",
        notes: ""
    });

    const loadBills = async () => {
        setLoading(true);
        try {
            const savedBills = await readBills();
            setBills(Array.isArray(savedBills) ? savedBills.sort((a, b) => (b.billDate || "").localeCompare(a.billDate || "")) : []);
            setError("");
        } catch (storageError) {
            setError(storageError.message || "Could not load bills from this browser.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadBills();
    }, []);

    const categories = useMemo(
        () => [...new Set(bills.map((bill) => bill.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
        [bills]
    );
    const todayValue = getLocalDateInputValue();
    const unpaidBills = bills.filter((bill) => bill.status !== "paid");
    const paidBills = bills.filter((bill) => bill.status === "paid");
    const unpaidTotal = unpaidBills.reduce((sum, bill) => sum + (Number(bill.amount) || 0), 0);

    const dueReminders = useMemo(() => bills
        .map((bill) => ({ bill, dueInfo: getDueInfo(bill, todayValue) }))
        .filter(({ dueInfo }) => dueInfo)
        .sort((a, b) => (a.bill.dueDate || "").localeCompare(b.bill.dueDate || "")), [bills, todayValue]);

    const filteredBills = useMemo(() => {
        const query = search.trim().toLowerCase();
        return bills.filter((bill) => {
            const matchesSearch = `${bill.name || ""} ${bill.category || ""} ${bill.notes || ""} ${bill.fileName || ""}`.toLowerCase().includes(query);
            const matchesStatus = statusFilter === "all" || bill.status === statusFilter;
            const matchesCategory = categoryFilter === "all" || bill.category === categoryFilter;
            return matchesSearch && matchesStatus && matchesCategory;
        }).sort((a, b) => (b.billDate || "").localeCompare(a.billDate || ""));
    }, [bills, search, statusFilter, categoryFilter]);

    const resetForm = () => {
        setFormData({
            name: "",
            category: "",
            amount: "",
            billDate: getLocalDateInputValue(),
            dueDate: "",
            status: "unpaid",
            notes: ""
        });
        setSelectedFile(null);
        setEditingId(null);
        setFormError("");
    };

    const handleChange = (event) => {
        setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
    };

    const handleFileChange = (event) => {
        const file = event.target.files?.[0] || null;
        const isSupportedImage = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file?.type);
        if (file && !(file.type === "application/pdf" || isSupportedImage)) {
            setFormError("Choose an image or PDF file.");
            event.target.value = "";
            setSelectedFile(null);
            return;
        }
        setFormError("");
        setSelectedFile(file);
        if (file && !formData.name.trim()) {
            setFormData((current) => ({ ...current, name: file.name.replace(/\.[^.]+$/, "") }));
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setFormError("");
        const existingBill = editingId ? bills.find((bill) => bill.id === editingId) : null;
        if (!existingBill && !selectedFile) {
            setFormError("Upload a bill image or PDF before saving.");
            return;
        }

        const bill = {
            id: editingId || createId(),
            name: formData.name.trim(),
            category: formData.category.trim(),
            amount: Number(formData.amount),
            billDate: formData.billDate,
            dueDate: formData.dueDate,
            status: formData.status,
            notes: formData.notes.trim(),
            file: selectedFile || existingBill?.file || null,
            fileName: selectedFile?.name || existingBill?.fileName || "",
            fileType: selectedFile?.type || existingBill?.fileType || "",
            createdAt: existingBill?.createdAt || new Date().toISOString()
        };

        try {
            await saveBill(bill);
            setBills((current) => [bill, ...current.filter((item) => item.id !== bill.id)].sort((a, b) => (b.billDate || "").localeCompare(a.billDate || "")));
            resetForm();
            setFormOpen(false);
            setError("");
        } catch (storageError) {
            setFormError(storageError.message || "Could not save this bill. Your browser storage may be full.");
        }
    };

    const handleEdit = (bill) => {
        setFormData({
            name: bill.name || "",
            category: bill.category || "",
            amount: String(bill.amount ?? ""),
            billDate: bill.billDate || getLocalDateInputValue(),
            dueDate: bill.dueDate || "",
            status: bill.status || "unpaid",
            notes: bill.notes || ""
        });
        setSelectedFile(null);
        setEditingId(bill.id);
        setFormError("");
        setFormOpen(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const handleStatusChange = async (bill) => {
        const updatedBill = { ...bill, status: bill.status === "paid" ? "unpaid" : "paid" };
        try {
            await saveBill(updatedBill);
            setBills((current) => current.map((item) => item.id === bill.id ? updatedBill : item));
            setError("");
        } catch (storageError) {
            setError(storageError.message || "Could not update this payment status.");
        }
    };

    const handleDelete = async (bill) => {
        if (!window.confirm(`Delete “${bill.name}” and its receipt?`)) return;
        try {
            await removeBill(bill.id);
            setBills((current) => current.filter((item) => item.id !== bill.id));
            if (editingId === bill.id) resetForm();
            setError("");
        } catch (storageError) {
            setError(storageError.message || "Could not delete this bill.");
        }
    };

    return (
        <section className="mx-auto w-full max-w-7xl">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800">Bills &amp; Receipts</h2>
                    <p className="mt-1 text-sm text-gray-500">Keep bill files, payment status, and due dates together.</p>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        if (formOpen) resetForm();
                        setFormOpen((open) => !open);
                    }}
                    className="inline-flex items-center justify-center rounded-xl bg-blue-500/90 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-600"
                >
                    {formOpen ? "Close form" : "Add bill"}
                </button>
            </div>

            {error && (
                <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <span>{error}</span>
                    <button type="button" onClick={loadBills} className="font-semibold underline underline-offset-2">Try again</button>
                </div>
            )}

            {dueReminders.length > 0 && (
                <section aria-label="Payment reminders" className={`mb-5 rounded-2xl border p-5 ${dueReminders.some(({ dueInfo }) => dueInfo.kind === "overdue" || dueInfo.kind === "today") ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                    <h3 className="font-semibold">Payment reminders</h3>
                    <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                        {dueReminders.map(({ bill, dueInfo }) => (
                            <li key={bill.id} className="flex flex-wrap items-center justify-between gap-2">
                                <span><span className="font-medium">{bill.name}</span> · {formatAmount(bill.amount)}</span>
                                <span className="font-semibold">{dueInfo.label}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">All bills</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{bills.length}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Unpaid amount</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{formatAmount(unpaidTotal)}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Unpaid</p>
                    <p className="mt-1 text-2xl font-bold text-amber-700">{unpaidBills.length}</p>
                </article>
                <article className="rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl">
                    <p className="text-sm text-gray-500">Paid</p>
                    <p className="mt-1 text-2xl font-bold text-gray-800">{paidBills.length}</p>
                </article>
            </div>

            {formOpen && (
                <article className="mb-6 rounded-2xl border border-white/50 bg-white/60 p-5 shadow-sm backdrop-blur-xl sm:p-6">
                    <div className="mb-5">
                        <h3 className="font-semibold text-gray-800">{editingId ? "Edit bill" : "Add a bill or receipt"}</h3>
                        <p className="mt-1 text-sm text-gray-500">Upload an image or PDF and record the payment details.</p>
                    </div>
                    <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
                        <label className="text-sm font-medium text-gray-700" htmlFor="bill-file">
                            Bill image or PDF {editingId ? "(optional)" : ""}
                            <input
                                id="bill-file"
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                                onChange={handleFileChange}
                                required={!editingId}
                                className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-3 py-2 text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:font-medium file:text-blue-700"
                            />
                            {editingId && <span className="mt-1 block text-xs font-normal text-gray-500">Leave empty to keep the current receipt.</span>}
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="bill-name">
                            Bill or merchant name
                            <input id="bill-name" name="name" value={formData.name} onChange={handleChange} placeholder="e.g. Electricity bill" required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="bill-category">
                            Category
                            <input id="bill-category" name="category" list="bill-category-options" value={formData.category} onChange={handleChange} placeholder="e.g. Utilities" required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                            <datalist id="bill-category-options">{categories.map((category) => <option key={category} value={category} />)}</datalist>
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="bill-amount">
                            Amount
                            <div className="mt-1.5 flex items-center rounded-xl border border-gray-200 bg-white/70 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
                                <span className="pl-4 text-gray-500">₹</span>
                                <input id="bill-amount" name="amount" type="number" min="0.01" step="0.01" value={formData.amount} onChange={handleChange} placeholder="0.00" required className="w-full rounded-xl bg-transparent px-3 py-2.5 text-gray-800 outline-none" />
                            </div>
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="bill-date">
                            Bill date
                            <input id="bill-date" name="billDate" type="date" value={formData.billDate} onChange={handleChange} required className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="bill-due-date">
                            Payment due date <span className="font-normal text-gray-400">(optional)</span>
                            <input id="bill-due-date" name="dueDate" type="date" value={formData.dueDate} onChange={handleChange} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                        </label>
                        <label className="text-sm font-medium text-gray-700" htmlFor="bill-status">
                            Payment status
                            <select id="bill-status" name="status" value={formData.status} onChange={handleChange} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
                                <option value="unpaid">Unpaid</option>
                                <option value="paid">Paid</option>
                            </select>
                        </label>
                        <label className="text-sm font-medium text-gray-700 md:col-span-2" htmlFor="bill-notes">
                            Notes <span className="font-normal text-gray-400">(optional)</span>
                            <textarea id="bill-notes" name="notes" rows="2" value={formData.notes} onChange={handleChange} placeholder="Add a note about this bill..." className="mt-1.5 w-full resize-y rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-gray-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                        </label>
                        {formError && <p role="alert" className="text-sm text-red-600 md:col-span-2">{formError}</p>}
                        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                            <button type="submit" className="rounded-xl bg-blue-500/90 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-600">{editingId ? "Save changes" : "Save bill"}</button>
                            <button type="button" onClick={() => { resetForm(); setFormOpen(false); }} className="rounded-xl bg-gray-100 px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200">Cancel</button>
                        </div>
                    </form>
                </article>
            )}

            <article className="overflow-hidden rounded-2xl border border-white/50 bg-white/60 shadow-sm backdrop-blur-xl">
                <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div>
                        <h3 className="font-semibold text-gray-800">Your bills</h3>
                        <p className="mt-1 text-sm text-gray-500">{filteredBills.length} {filteredBills.length === 1 ? "record" : "records"}</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                        <label className="sr-only" htmlFor="bill-search">Search bills</label>
                        <input id="bill-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search bills..." className="w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-sm text-gray-800 outline-none placeholder:text-gray-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
                        <label className="sr-only" htmlFor="bill-status-filter">Filter by payment status</label>
                        <select id="bill-status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
                            <option value="all">All statuses</option>
                            <option value="unpaid">Unpaid</option>
                            <option value="paid">Paid</option>
                        </select>
                        <label className="sr-only" htmlFor="bill-category-filter">Filter by category</label>
                        <select id="bill-category-filter" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="w-full rounded-xl border border-gray-200 bg-white/70 px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
                            <option value="all">All categories</option>
                            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                        </select>
                    </div>
                </div>

                {loading ? (
                    <p className="p-8 text-center text-sm text-gray-500">Loading bills...</p>
                ) : filteredBills.length === 0 ? (
                    <div className="px-5 py-12 text-center">
                        <p className="font-medium text-gray-700">{bills.length ? "No bills match these filters" : "No bills saved yet"}</p>
                        <p className="mt-1 text-sm text-gray-500">{bills.length ? "Try a different search or filter." : "Upload a bill image or PDF to start keeping payment records."}</p>
                    </div>
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {filteredBills.map((bill) => {
                            const dueInfo = getDueInfo(bill, todayValue);
                            return (
                                <li key={bill.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                                    <div className="flex min-w-0 items-start gap-3">
                                        <BillAttachment file={bill.file} fileName={bill.fileName} fileType={bill.fileType} />
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h4 className="truncate font-semibold text-gray-800">{bill.name}</h4>
                                                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${bill.status === "paid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                                                    {bill.status === "paid" ? "Paid" : "Unpaid"}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-sm text-gray-500">{bill.category} · Bill date {formatDate(bill.billDate)}</p>
                                            <p className="mt-1 text-sm text-gray-500">
                                                {bill.dueDate ? `Due ${formatDate(bill.dueDate)}` : "No due date"}
                                                {dueInfo && <span className={`ml-2 font-medium ${dueInfo.kind === "soon" ? "text-amber-700" : "text-red-600"}`}>{dueInfo.label}</span>}
                                            </p>
                                            {bill.notes && <p className="mt-1 max-w-xl truncate text-sm text-gray-500">{bill.notes}</p>}
                                            {bill.fileName && <p className="mt-1 max-w-xl truncate text-xs text-gray-400">{bill.fileName}</p>}
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:justify-end">
                                        <span className="font-semibold text-gray-800">{formatAmount(bill.amount)}</span>
                                        <div className="flex gap-2">
                                            <button type="button" onClick={() => handleStatusChange(bill)} className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 transition hover:bg-blue-100">
                                                Mark {bill.status === "paid" ? "unpaid" : "paid"}
                                            </button>
                                            <button type="button" onClick={() => handleEdit(bill)} className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200">Edit</button>
                                            <button type="button" onClick={() => handleDelete(bill)} className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 transition hover:bg-red-100">Delete</button>
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </article>
            <p className="mt-3 text-xs text-gray-400">Bills and receipt files are stored in this browser on this device.</p>
        </section>
    );
}

export default Bills;
