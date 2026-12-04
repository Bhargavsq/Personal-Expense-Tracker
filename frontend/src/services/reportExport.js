const xmlEscape = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");

const htmlEscape = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getColumnName = (columnNumber) => {
    let name = "";
    let current = columnNumber;
    while (current > 0) {
        const remainder = (current - 1) % 26;
        name = String.fromCharCode(65 + remainder) + name;
        current = Math.floor((current - 1) / 26);
    }
    return name;
};

const createWorksheetXml = (rows) => {
    const sheetRows = rows.map((row, rowIndex) => {
        const cells = row.map((value, columnIndex) => {
            const reference = `${getColumnName(columnIndex + 1)}${rowIndex + 1}`;
            if (typeof value === "number" && Number.isFinite(value)) {
                return `<c r="${reference}"><v>${value}</v></c>`;
            }
            return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
        }).join("");
        return `<row r="${rowIndex + 1}">${cells}</row>`;
    }).join("");

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;
};

const createCrcTable = () => {
    const table = new Uint32Array(256);
    for (let index = 0; index < 256; index += 1) {
        let value = index;
        for (let bit = 0; bit < 8; bit += 1) {
            value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
        }
        table[index] = value >>> 0;
    }
    return table;
};

const CRC_TABLE = createCrcTable();

const getCrc32 = (bytes) => {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
};

const putUint16 = (view, offset, value) => view.setUint16(offset, value, true);
const putUint32 = (view, offset, value) => view.setUint32(offset, value, true);

const createStoredZip = (files) => {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let localOffset = 0;
    const date = new Date();
    const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
    const dosDate = (Math.max(date.getFullYear(), 1980) - 1980) << 9 | ((date.getMonth() + 1) << 5) | date.getDate();

    files.forEach(({ name, contents }) => {
        const nameBytes = encoder.encode(name);
        const dataBytes = encoder.encode(contents);
        const crc = getCrc32(dataBytes);

        const localHeader = new Uint8Array(30 + nameBytes.length);
        const localView = new DataView(localHeader.buffer);
        putUint32(localView, 0, 0x04034b50);
        putUint16(localView, 4, 20);
        putUint16(localView, 6, 0x0800);
        putUint16(localView, 8, 0);
        putUint16(localView, 10, dosTime);
        putUint16(localView, 12, dosDate);
        putUint32(localView, 14, crc);
        putUint32(localView, 18, dataBytes.length);
        putUint32(localView, 22, dataBytes.length);
        putUint16(localView, 26, nameBytes.length);
        putUint16(localView, 28, 0);
        localHeader.set(nameBytes, 30);
        localParts.push(localHeader, dataBytes);

        const centralHeader = new Uint8Array(46 + nameBytes.length);
        const centralView = new DataView(centralHeader.buffer);
        putUint32(centralView, 0, 0x02014b50);
        putUint16(centralView, 4, 20);
        putUint16(centralView, 6, 20);
        putUint16(centralView, 8, 0x0800);
        putUint16(centralView, 10, 0);
        putUint16(centralView, 12, dosTime);
        putUint16(centralView, 14, dosDate);
        putUint32(centralView, 16, crc);
        putUint32(centralView, 20, dataBytes.length);
        putUint32(centralView, 24, dataBytes.length);
        putUint16(centralView, 28, nameBytes.length);
        putUint16(centralView, 30, 0);
        putUint16(centralView, 32, 0);
        putUint16(centralView, 34, 0);
        putUint16(centralView, 36, 0);
        putUint32(centralView, 38, 0);
        putUint32(centralView, 42, localOffset);
        centralHeader.set(nameBytes, 46);
        centralParts.push(centralHeader);

        localOffset += localHeader.length + dataBytes.length;
    });

    const centralSize = centralParts.reduce((size, part) => size + part.length, 0);
    const endRecord = new Uint8Array(22);
    const endView = new DataView(endRecord.buffer);
    putUint32(endView, 0, 0x06054b50);
    putUint16(endView, 4, 0);
    putUint16(endView, 6, 0);
    putUint16(endView, 8, files.length);
    putUint16(endView, 10, files.length);
    putUint32(endView, 12, centralSize);
    putUint32(endView, 16, localOffset);
    putUint16(endView, 20, 0);

    return new Blob([...localParts, ...centralParts, endRecord], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
};

const makeWorkbookRows = (report) => [
    ["Personal Expense Tracker — Financial Report"],
    ["Report type", report.title],
    ["Period", report.periodLabel],
    ["Generated", report.generatedAt],
    [],
    ["Summary"],
    ["Metric", "Value"],
    ["Transaction count", report.expenses.length],
    ["Total expenses", report.total],
    ["Average transaction", report.average],
    [],
    ["Category breakdown"],
    ["Category", "Transactions", "Total spent", "Share of total"],
    ...report.categories.map((category) => [category.name, category.count, category.total, `${category.percentage.toFixed(1)}%`]),
    [],
    ["Transactions"],
    ["Date", "Description", "Category", "Amount"],
    ...report.expenses.map((expense) => [expense.date, expense.title, expense.category, expense.amount])
];

const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadExcelReport = (report) => {
    const files = [
        {
            name: "[Content_Types].xml",
            contents: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
        },
        {
            name: "_rels/.rels",
            contents: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
        },
        {
            name: "xl/workbook.xml",
            contents: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Financial Report" sheetId="1" r:id="rId1"/></sheets></workbook>'
        },
        {
            name: "xl/_rels/workbook.xml.rels",
            contents: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
        },
        {
            name: "xl/worksheets/sheet1.xml",
            contents: createWorksheetXml(makeWorkbookRows(report))
        }
    ];

    downloadBlob(createStoredZip(files), `${report.filename}.xlsx`);
};

export const openReportPdf = (report) => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return false;

    const categoryRows = report.categories.map((category) => `
        <tr><td>${htmlEscape(category.name)}</td><td>${category.count}</td><td>${htmlEscape(category.formattedTotal)}</td><td>${category.percentage.toFixed(1)}%</td></tr>
    `).join("");
    const expenseRows = report.expenses.map((expense) => `
        <tr><td>${htmlEscape(expense.date)}</td><td>${htmlEscape(expense.title)}</td><td>${htmlEscape(expense.category)}</td><td class="amount">${htmlEscape(expense.formattedAmount)}</td></tr>
    `).join("");

    const html = `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <title>${htmlEscape(report.title)} — ${htmlEscape(report.periodLabel)}</title>
    <style>
        :root { color-scheme: light; font-family: Arial, sans-serif; color: #1f2937; }
        body { margin: 36px; }
        h1 { margin: 0; font-size: 25px; }
        h2 { margin: 28px 0 10px; font-size: 16px; }
        .meta { margin-top: 8px; color: #6b7280; font-size: 13px; }
        .summary { display: flex; gap: 12px; margin-top: 22px; }
        .metric { flex: 1; padding: 14px; border: 1px solid #e5e7eb; border-radius: 10px; }
        .metric span { display: block; color: #6b7280; font-size: 12px; }
        .metric strong { display: block; margin-top: 5px; font-size: 18px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: left; }
        th { background: #f9fafb; color: #4b5563; font-weight: 600; }
        td.amount { text-align: right; }
        th.amount { text-align: right; }
        .empty { padding: 18px 8px; color: #6b7280; }
        @media print { body { margin: 14mm; } .summary { break-inside: avoid; } tr { break-inside: avoid; } }
    </style>
</head>
<body>
    <h1>${htmlEscape(report.title)}</h1>
    <p class="meta">${htmlEscape(report.periodLabel)} · Generated ${htmlEscape(report.generatedAt)}</p>
    <div class="summary">
        <div class="metric"><span>Transactions</span><strong>${report.expenses.length}</strong></div>
        <div class="metric"><span>Total expenses</span><strong>${htmlEscape(report.formattedTotal)}</strong></div>
        <div class="metric"><span>Average transaction</span><strong>${htmlEscape(report.formattedAverage)}</strong></div>
    </div>
    <h2>Category breakdown</h2>
    <table><thead><tr><th>Category</th><th>Transactions</th><th>Total spent</th><th>Share of total</th></tr></thead>
        <tbody>${categoryRows || '<tr><td class="empty" colspan="4">No expenses for this period.</td></tr>'}</tbody>
    </table>
    <h2>Transactions</h2>
    <table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amount">Amount</th></tr></thead>
        <tbody>${expenseRows || '<tr><td class="empty" colspan="4">No expenses for this period.</td></tr>'}</tbody>
    </table>
</body>
</html>`;

    let hasPrinted = false;
    const printWhenReady = () => {
        if (hasPrinted) return;
        hasPrinted = true;
        printWindow.focus();
        printWindow.print();
    };
    printWindow.onload = printWhenReady;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    window.setTimeout(printWhenReady, 500);
    return true;
};
