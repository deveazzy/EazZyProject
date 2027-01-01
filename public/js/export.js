import {
  state,
  t,
  esc,
  rupiah,
  formatDate,
  toast,
  showModal,
  icon,
  renderIcons,
  setButtonLoading,
  statusLabel,
  orderStatusLabel,
  paymentLabel,
  paymentMethodTypeLabel,
  shipmentLabel,
  enhanceTomSelect,
  setSelectValue,
  setSelectDisabled,
  setTomSelectOptions,
  qrDataUrl,
} from "./core.js?v=20270102c";

/* ---------- Paper & formatting helpers ---------- */

export const PAPER_SIZES = {
  a4: { label: "A4 (210 × 297 mm)", w: 210, h: 297, group: "std" },
  f4: { label: "F4 / Folio (215 × 330 mm)", w: 215, h: 330, group: "std" },
  letter: { label: "Letter (216 × 279 mm)", w: 215.9, h: 279.4, group: "std" },
  legal: { label: "Legal (216 × 356 mm)", w: 215.9, h: 355.6, group: "std" },
  a3: { label: "A3 (297 × 420 mm)", w: 297, h: 420, group: "std" },
  a5: { label: "A5 (148 × 210 mm)", w: 148, h: 210, group: "std" },
  thermal80: { label: "Thermal 80 mm (struk)", w: 80, h: 297, group: "thermal" },
  thermal58: { label: "Thermal 58 mm (struk)", w: 58, h: 297, group: "thermal" },
};

const MARGINS = {
  normal: { label: "Normal (12 mm)", mm: 12 },
  narrow: { label: "Sempit (6 mm)", mm: 6 },
  wide: { label: "Lebar (20 mm)", mm: 20 },
};

const TABLE_PAPERS = ["a4", "f4", "letter", "legal", "a3", "a5"];
const DOC_PAPERS = {
  invoice: ["a4", "f4", "letter", "legal", "a5"],
  receipt: ["thermal80", "thermal58", "a5", "a4"],
};

function isThermal(paper) {
  return PAPER_SIZES[paper]?.group === "thermal";
}

function paperDims(paper, orientation) {
  const p = PAPER_SIZES[paper] || PAPER_SIZES.a4;
  if (p.group === "thermal") return { w: p.w, h: p.h };
  const landscape = orientation === "landscape";
  return landscape ? { w: p.h, h: p.w } : { w: p.w, h: p.h };
}

function marginMm(paper, margin) {
  if (isThermal(paper)) return 4;
  return (MARGINS[margin] || MARGINS.normal).mm;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function nowStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function todaySlug() {
  const d = new Date();
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
}

function safeFilename(name) {
  return String(name || "data")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "data";
}

function pdfSafe(value) {
  return String(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/[−]/g, "-")
    .replace(/[≤]/g, "<=")
    .replace(/[≥]/g, ">=")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[…]/g, "...")
    .replace(/[→]/g, "->");
}

function storeInfo(store) {
  const name = store?.name || "EazZy Apps";
  const addr = [store?.address, store?.city, store?.province, store?.postal_code].filter(Boolean).join(", ");
  const contact = [store?.phone, store?.email].filter(Boolean).join(" • ");
  return {
    name,
    addr,
    contact,
    website: store?.slug ? `apps.eaz-zy.site/toko/${store.slug}` : "",
    logo: store?.logo_url || "",
    raw: store || null,
  };
}

function directPaymentDisclaimer() {
  return t("EazZy Apps hanya menyediakan halaman toko online dan pencatatan pesanan. EazZy Apps bukan pihak dalam transaksi, tidak menampung dana, dan tidak mengambil potongan transaksi. Pembayaran dilakukan langsung oleh pembeli kepada toko melalui metode pembayaran yang dikelola pemilik toko.");
}

function policyEntries(store) {
  const raw = store || {};
  return [
    ["shipping_policy", t("Kebijakan Pengiriman")],
    ["return_policy", t("Retur & Pengembalian Dana")],
    ["warranty_policy", t("Garansi")],
    ["cancellation_policy", t("Pembatalan Pesanan")],
    ["contact_hours", t("Jam Layanan & Kontak")],
  ]
    .map(([key, label]) => ({ key, label, value: String(raw[key] || "").trim() }))
    .filter((item) => item.value);
}

export function policyFootNotes(store) {
  const entries = policyEntries(store);
  const lines = entries.map((item) => `${item.label}: ${item.value}`);
  lines.push(`${t("Catatan Platform")}: ${directPaymentDisclaimer()}`);
  return lines;
}

function absoluteMediaUrl(url) {
  const value = String(url || "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  return `${location.origin}${value.startsWith("/") ? "" : "/"}${value}`;
}

function csvEscape(value) {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function rawCell(col, row) {
  const v = col.get ? col.get(row) : row[col.key];
  return v === null || v === undefined ? "" : v;
}

function displayCell(col, row) {
  const raw = rawCell(col, row);
  if (col.format) return col.format(raw, row);
  if (col.type === "currency") return rupiah(raw);
  return raw === "" ? "-" : String(raw);
}

function sheetCell(col, row) {
  const raw = rawCell(col, row);
  if (col.type === "currency" || col.type === "number") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }
  return displayCell(col, row);
}

function pdfCell(col, row) {
  return pdfSafe(displayCell(col, row));
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1200);
}

/* ---------- Vendor loading (on demand) ---------- */

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-vendor-src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "1") return resolve();
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("load failed")), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.dataset.vendorSrc = src;
    s.addEventListener("load", () => { s.dataset.loaded = "1"; resolve(); }, { once: true });
    s.addEventListener("error", () => reject(new Error("load failed")), { once: true });
    document.head.appendChild(s);
  });
}

async function ensureJsPdf() {
  if (!(window.jspdf && window.jspdf.jsPDF)) {
    await loadScript("/assets/vendor/jspdf/jspdf.umd.min.js?v=20270102c");
  }
  if (!(window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API && window.jspdf.jsPDF.API.autoTable)) {
    await loadScript("/assets/vendor/jspdf/jspdf.plugin.autotable.min.js?v=20270102c");
  }
  if (!(window.jspdf && window.jspdf.jsPDF)) throw new Error(t("Gagal memuat pustaka ekspor"));
  return window.jspdf.jsPDF;
}

async function ensureXlsx() {
  if (!window.XLSX) await loadScript("/assets/vendor/xlxs/xlsx.min.js?v=20270102c");
  if (!window.XLSX) throw new Error(t("Gagal memuat pustaka ekspor"));
  return window.XLSX;
}

/* ---------- Print window ---------- */

function openPrintWindow(html) {
  const win = window.open("", "_blank", "width=960,height=760");
  if (!win) {
    toast(t("Popup diblokir browser. Izinkan popup untuk mencetak."), "error");
    return false;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  const trigger = () => {
    try { win.focus(); win.print(); } catch {}
  };
  try {
    const printBtn = win.document.querySelector("[data-print]");
    if (printBtn) printBtn.addEventListener("click", trigger);
    const closeBtn = win.document.querySelector("[data-close]");
    if (closeBtn) closeBtn.addEventListener("click", () => { try { win.close(); } catch {} });
  } catch {}
  if (win.document.readyState === "complete") setTimeout(trigger, 280);
  else win.addEventListener("load", () => setTimeout(trigger, 280), { once: true });
  return true;
}

function printDocumentShell({ title, pageCss, bodyCss = "", content }) {
  return `<!DOCTYPE html>
<html lang="${state.lang === "en" ? "en" : "id"}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<style>
  @page { ${pageCss} }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; background: #e2e8f0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .no-print { position: sticky; top: 0; z-index: 10; display: flex; gap: 8px; justify-content: center; padding: 10px; background: #0f172a; }
  .no-print button { font: inherit; font-size: 13px; font-weight: 600; padding: 8px 16px; border-radius: 8px; border: 1px solid #334155; background: #1e293b; color: #fff; cursor: pointer; }
  .no-print button.primary { background: #2563eb; border-color: #2563eb; }
  .sheet { background: #fff; margin: 18px auto; padding: 26px; box-shadow: 0 12px 30px -18px rgba(2,6,23,.45); max-width: 1000px; }
  .doc-head { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 12px; }
  .doc-brand { font-size: 18px; font-weight: 800; color: #0f172a; }
  .doc-brand small { display: block; font-size: 10px; font-weight: 400; color: #475569; margin-top: 3px; line-height: 1.45; }
  .doc-title { text-align: right; }
  .doc-title h1 { margin: 0; font-size: 16px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: #2563eb; }
  .doc-title p { margin: 3px 0 0; font-size: 10px; color: #475569; }
  .doc-meta { font-size: 10px; color: #475569; margin-bottom: 12px; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  thead { display: table-header-group; }
  th { background: #2563eb; color: #fff; text-align: left; padding: 7px 8px; font-weight: 700; font-size: 9.5px; text-transform: uppercase; letter-spacing: .03em; }
  td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  tbody tr:nth-child(even) td { background: #f8fafc; }
  tr { page-break-inside: avoid; }
  .right { text-align: right; }
  .center { text-align: center; }
  .strong { font-weight: 700; }
  .muted { color: #64748b; }
  .doc-footer { margin-top: 14px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 9px; color: #64748b; display: flex; justify-content: space-between; gap: 12px; }
  .doc-note { margin-top: 10px; font-size: 10px; color: #475569; }
  .doc-notes { margin-top: 14px; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; page-break-inside: avoid; }
  .doc-notes-title { font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: .04em; color: #0f172a; margin-bottom: 5px; }
  .doc-notes-line { font-size: 9px; line-height: 1.5; color: #475569; white-space: pre-line; margin-top: 3px; }
  .section-table { margin-bottom: 16px; page-break-inside: auto; }
  .section-table h2 { font-size: 11px; margin: 0 0 6px; color: #0f172a; }
  .summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 8px; margin-bottom: 14px; }
  .summary-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; }
  .summary-box span { display: block; font-size: 8.5px; color: #64748b; text-transform: uppercase; letter-spacing: .04em; }
  .summary-box strong { display: block; font-size: 12px; margin-top: 3px; }
  .empty { font-size: 10px; color: #64748b; padding: 8px 0; }
  ${bodyCss}
  @media print {
    body { background: #fff; }
    .no-print { display: none !important; }
    .sheet { margin: 0; padding: 0; box-shadow: none; max-width: none; }
  }
</style>
</head>
<body>
<div class="no-print"><button class="primary" data-print>${esc(t("Cetak"))}</button><button data-close>${esc(t("Tutup"))}</button></div>
${content}
</body>
</html>`;
}

/* ---------- Generic table export ---------- */

function tableHeadHtml(columns) {
  return `<tr>${columns.map((c) => `<th class="${c.align === "right" ? "right" : ""}">${esc(c.label)}</th>`).join("")}</tr>`;
}

function tableBodyHtml(columns, rows) {
  return rows.map((r) => `<tr>${columns.map((c) => `<td class="${c.align === "right" ? "right" : ""}">${esc(displayCell(c, r))}</td>`).join("")}</tr>`).join("");
}

function buildTablePrintHtml({ title, subtitle, metaLines, store, columns, rows, paper, orientation, margin, footerNotes = [] }) {
  const dims = paperDims(paper, orientation);
  const m = marginMm(paper, margin);
  const thermal = isThermal(paper);
  const info = storeInfo(store);
  const meta = (metaLines || []).filter(Boolean).map((l) => esc(l)).join(" • ");
  const notes = (footerNotes || []).filter(Boolean);
  const notesHtml = notes.length
    ? `<div class="doc-notes"><div class="doc-notes-title">${esc(t("Instruksi Pembayaran & Kebijakan Toko"))}</div>${notes.map((line) => `<div class="doc-notes-line">${esc(line)}</div>`).join("")}</div>`
    : "";
  const content = `<div class="sheet">
    <header class="doc-head">
      <div class="doc-brand">${esc(info.name)}<small>${esc([info.addr, info.contact, info.website].filter(Boolean).join("<br>"))}</small></div>
      <div class="doc-title"><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>
    </header>
    ${meta ? `<div class="doc-meta">${meta}</div>` : ""}
    <table>
      <thead>${tableHeadHtml(columns)}</thead>
      <tbody>${tableBodyHtml(columns, rows)}</tbody>
    </table>
    ${notesHtml}
    <div class="doc-footer"><span>${esc(info.name)} • EazZy Apps</span><span>${esc(t("Dicetak"))}: ${esc(nowStamp())}</span></div>
  </div>`;
  return printDocumentShell({
    title: `${title} — ${info.name}`,
    pageCss: `size: ${dims.w}mm ${dims.h}mm; margin: ${m}mm;`,
    bodyCss: thermal ? `body { font-size: 9px; } table { font-size: 8px; } th, td { padding: 3px 4px; } .sheet { max-width: ${dims.w}mm; } .doc-head { flex-direction: column; gap: 4px; } .doc-title { text-align: left; } .summary-grid { grid-template-columns: repeat(2, minmax(0,1fr)); }` : "",
    content,
  });
}

async function runTableExport({ title, subtitle, metaLines, store, columns, rows, filename, settings, footerNotes = [] }) {
  const base = safeFilename(filename || title);
  const fmt = settings.format;
  const notes = (footerNotes || []).filter(Boolean);
  if (fmt === "csv") {
    const header = columns.map((c) => csvEscape(c.label)).join(",");
    const lines = rows.map((r) => columns.map((c) => csvEscape(sheetCell(c, r))).join(","));
    if (notes.length) {
      lines.push("");
      lines.push(csvEscape(t("Instruksi Pembayaran & Kebijakan Toko")));
      notes.forEach((line) => lines.push(csvEscape(line)));
    }
    downloadBlob(new Blob(["\ufeff" + [header, ...lines].join("\r\n")], { type: "text/csv;charset=utf-8;" }), `${base}.csv`);
    toast(t("File berhasil diunduh"), "success");
    return;
  }
  if (fmt === "xlsx") {
    const XLSX = await ensureXlsx();
    const dataAoa = [columns.map((c) => c.label), ...rows.map((r) => columns.map((c) => sheetCell(c, r)))];
    const aoa = [...dataAoa];
    if (notes.length) {
      aoa.push([]);
      aoa.push([t("Instruksi Pembayaran & Kebijakan Toko")]);
      notes.forEach((line) => aoa.push([line]));
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = columns.map((c, idx) => {
      const maxLen = Math.max(String(c.label).length, ...rows.slice(0, 200).map((r) => String(displayCell(c, r)).length));
      return { wch: Math.min(42, Math.max(10, maxLen + 2)) };
    });
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, dataAoa.length - 1), c: Math.max(0, columns.length - 1) } }) };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, safeFilename(title).slice(0, 31) || "Data");
    XLSX.writeFile(wb, `${base}.xlsx`);
    toast(t("File berhasil diunduh"), "success");
    return;
  }
  if (fmt === "pdf") {
    const jsPDF = await ensureJsPdf();
    const doc = generateTablePdf(jsPDF, { title, subtitle, metaLines, store, columns, rows, settings, footerNotes: notes });
    doc.save(`${base}.pdf`);
    toast(t("File berhasil diunduh"), "success");
    return;
  }
  if (fmt === "print") {
    const html = buildTablePrintHtml({ title, subtitle, metaLines, store, columns, rows, paper: settings.paper, orientation: settings.orientation, margin: settings.margin, footerNotes: notes });
    if (!openPrintWindow(html)) throw new Error(t("Popup diblokir browser. Izinkan popup untuk mencetak."));
    toast(t("Dokumen siap dicetak"), "info", 2200);
    return;
  }
}

function drawPdfHeader(doc, { pageW, marginMm, store, title, subtitle, metaLines }) {
  const info = storeInfo(store);
  let y = marginMm + 3;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe(info.name), marginMm, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const infoLine = [info.addr, info.contact, info.website].filter(Boolean).join(" • ");
  if (infoLine) {
    const lines = doc.splitTextToSize(pdfSafe(infoLine), pageW * 0.55);
    lines.slice(0, 2).forEach((line) => { y += 3.2; doc.text(line, marginMm, y); });
  }
  let ry = marginMm + 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(37, 99, 235);
  doc.text(pdfSafe(String(title || "")).toUpperCase(), pageW - marginMm, ry, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  if (subtitle) {
    ry += 4;
    const subLines = doc.splitTextToSize(pdfSafe(subtitle), pageW * 0.4);
    subLines.slice(0, 2).forEach((line) => { doc.text(line, pageW - marginMm, ry, { align: "right" }); ry += 3.3; });
  }
  y = Math.max(y, ry) + 2;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginMm, y, pageW - marginMm, y);
  y += 3.6;
  const meta = (metaLines || []).filter(Boolean).join(" • ");
  if (meta) {
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const metaLines2 = doc.splitTextToSize(pdfSafe(meta), pageW - marginMm * 2);
    metaLines2.slice(0, 2).forEach((line) => { doc.text(line, marginMm, y); y += 3.2; });
  }
  return y + 1.5;
}

function pdfTableStyles(columns) {
  const columnStyles = {};
  columns.forEach((c, idx) => {
    if (c.align === "right") columnStyles[idx] = { halign: "right" };
  });
  return columnStyles;
}

function drawPdfFooters(doc, { pageW, pageH, marginMm, store }) {
  const info = storeInfo(store);
  const total = doc.internal.getNumberOfPages();
  for (let i = 1; i <= total; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    const fy = pageH - Math.max(5, marginMm * 0.55);
    doc.line(marginMm, fy - 4, pageW - marginMm, fy - 4);
    doc.text(pdfSafe(`${info.name} • EazZy Apps • ${t("Dicetak")}: ${nowStamp()}`), marginMm, fy);
    doc.text(`${t("Halaman")} ${i} / ${total}`, pageW - marginMm, fy, { align: "right" });
  }
}

function generateTablePdf(jsPDF, { title, subtitle, metaLines, store, columns, rows, settings, footerNotes = [] }) {
  const { paper, orientation, margin } = settings;
  const dims = paperDims(paper, orientation);
  const marginMmVal = marginMm(paper, margin);
  const doc = new jsPDF({
    unit: "mm",
    format: [Math.min(dims.w, dims.h), Math.max(dims.w, dims.h)],
    orientation: dims.w > dims.h ? "landscape" : "portrait",
  });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  let y = drawPdfHeader(doc, { pageW, marginMm: marginMmVal, store, title, subtitle, metaLines });
  doc.autoTable({
    head: [columns.map((c) => pdfSafe(c.label))],
    body: rows.map((r) => columns.map((c) => pdfCell(c, r))),
    startY: y,
    margin: { left: marginMmVal, right: marginMmVal, top: marginMmVal, bottom: marginMmVal + 10 },
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2, textColor: [51, 65, 85], lineColor: [226, 232, 240], lineWidth: 0.1, overflow: "linebreak" },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold", fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    theme: "grid",
    columnStyles: pdfTableStyles(columns),
  });
  const notes = (footerNotes || []).filter(Boolean);
  if (notes.length) {
    let ny = doc.lastAutoTable.finalY + 6;
    const maxW = pageW - marginMmVal * 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    if (ny > pageH - marginMmVal - 18) { doc.addPage(); ny = marginMmVal + 4; }
    doc.text(pdfSafe(t("Instruksi Pembayaran & Kebijakan Toko")), marginMmVal, ny);
    ny += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    notes.forEach((note) => {
      const lines = doc.splitTextToSize(pdfSafe(note), maxW);
      lines.forEach((line) => {
        if (ny > pageH - marginMmVal - 12) { doc.addPage(); ny = marginMmVal + 4; }
        doc.text(line, marginMmVal, ny);
        ny += 3.3;
      });
      ny += 1;
    });
  }
  drawPdfFooters(doc, { pageW, pageH, marginMm: marginMmVal, store });
  return doc;
}

function paperFieldsHtml({ paperOptions, paper, orientation, margin, format }) {
  const paperOpts = paperOptions.map((k) => `<option value="${k}" ${paper === k ? "selected" : ""}>${esc(PAPER_SIZES[k].label)}</option>`).join("");
  const marginOpts = Object.entries(MARGINS).map(([k, v]) => `<option value="${k}" ${margin === k ? "selected" : ""}>${esc(t(v.label))}</option>`).join("");
  return `<div class="form-grid">
      <div class="field"><label class="label" for="export-paper">${esc(t("Ukuran Kertas"))} *</label><select class="select" id="export-paper" required>${paperOpts}</select></div>
      <div class="field"><label class="label" for="export-orientation">${esc(t("Orientasi"))} *</label><select class="select" id="export-orientation" required><option value="portrait" ${orientation === "portrait" ? "selected" : ""}>${esc(t("Portrait"))}</option><option value="landscape" ${orientation === "landscape" ? "selected" : ""}>${esc(t("Landscape"))}</option></select></div>
      <div class="field"><label class="label" for="export-margin">${esc(t("Margin"))} *</label><select class="select" id="export-margin" required>${marginOpts}</select></div>
    </div>
    <div class="export-hint" id="export-paper-hint"></div>
    <input type="hidden" id="export-paper-format" value="${esc(format)}">`;
}

function bindPaperSync(modal, { onFormatChange } = {}) {
  const formatEl = modal.querySelector("#export-format");
  const paperEl = modal.querySelector("#export-paper");
  const orientEl = modal.querySelector("#export-orientation");
  const marginEl = modal.querySelector("#export-margin");
  const paperSec = modal.querySelector("#export-paper-section");
  const noPaperHint = modal.querySelector("#export-nopaper-hint");
  const hint = modal.querySelector("#export-paper-hint");
  const confirmBtn = modal.querySelector("#export-confirm-btn");
  const sync = () => {
    const fmt = formatEl.value;
    const usesPaper = fmt === "pdf" || fmt === "print";
    paperSec?.classList.toggle("hidden", !usesPaper);
    noPaperHint?.classList.toggle("hidden", usesPaper);
    let thermalNow = false;
    if (paperEl && orientEl && marginEl) {
      thermalNow = isThermal(paperEl.value);
      if (thermalNow) {
        setSelectValue(orientEl, "portrait");
        setSelectValue(marginEl, "narrow");
      }
      setSelectDisabled(orientEl, thermalNow);
      setSelectDisabled(marginEl, thermalNow);
      if (hint) {
        const setting = thermalNow
          ? `${PAPER_SIZES[paperEl.value].label} • ${t("Portrait")} • ${t("Margin")} 4 mm`
          : `${PAPER_SIZES[paperEl.value].label} • ${t(orientEl.value === "landscape" ? "Landscape" : "Portrait")} • ${t(MARGINS[marginEl.value]?.label || "Normal (12 mm)")}`;
        hint.textContent = setting;
      }
    }
    if (confirmBtn) confirmBtn.innerHTML = `${icon(fmt === "print" ? "printer" : "download", "h-4 w-4")} ${esc(fmt === "print" ? t("Cetak Sekarang") : t("Ekspor"))}`;
    if (window.lucide) window.lucide.createIcons({ attrs: { "aria-hidden": "true" } });
    if (onFormatChange) onFormatChange();
  };
  formatEl?.addEventListener("change", sync);
  [paperEl, orientEl, marginEl].forEach((el) => el?.addEventListener("change", sync));
  sync();
}

export function openTableExport({
  title = t("Ekspor Data"),
  subtitle = "",
  metaLines = [],
  columns = [],
  rows = [],
  filename = "data",
  store = state.store,
  defaults = {},
  paperOptions = TABLE_PAPERS,
  footerNotes = [],
} = {}) {
  if (!rows.length) {
    toast(t("Tidak ada data untuk diekspor"), "error");
    return;
  }
  const d = {
    format: defaults.format || "pdf",
    paper: defaults.paper || "a4",
    orientation: defaults.orientation || "portrait",
    margin: defaults.margin || "normal",
  };
  const formatOpts = `<option value="csv" ${d.format === "csv" ? "selected" : ""}>CSV (.csv)</option>
    <option value="xlsx" ${d.format === "xlsx" ? "selected" : ""}>Excel (.xlsx)</option>
    <option value="pdf" ${d.format === "pdf" ? "selected" : ""}>PDF (.pdf)</option>
    <option value="print" ${d.format === "print" ? "selected" : ""}>${esc(t("Cetak / Print"))}</option>`;
  const body = `<form id="export-form" class="stack" novalidate>
    <div class="export-intro">${esc(t("Pilih format dan pengaturan kertas sebelum ekspor atau cetak."))}</div>
    <div class="export-stats">
      <span class="badge badge-neutral">${esc(t("Jumlah data"))}: ${rows.length}</span>
      ${subtitle ? `<span class="badge badge-neutral">${esc(subtitle)}</span>` : ""}
    </div>
    <div class="field"><label class="label" for="export-format">${esc(t("Format"))} *</label><select class="select" id="export-format" required>${formatOpts}</select></div>
    <div id="export-paper-section" class="stack">
      ${paperFieldsHtml({ paperOptions, paper: d.paper, orientation: d.orientation, margin: d.margin, format: d.format })}
    </div>
    <div class="export-hint" id="export-nopaper-hint">${esc(t("Pengaturan kertas hanya berlaku untuk PDF dan Cetak."))}</div>
  </form>`;
  showModal({
    title: t("Ekspor Data"),
    size: "modal-lg",
    body,
    footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
      <button type="button" class="btn btn-primary" id="export-confirm-btn">${icon("download", "h-4 w-4")} ${esc(t("Ekspor"))}</button>`,
    onMount(modal, close) {
      renderIcons(modal);
      modal.querySelectorAll("select").forEach((sel) => enhanceTomSelect(sel, { controlInput: null }));
      bindPaperSync(modal);
      const confirmBtn = modal.querySelector("#export-confirm-btn");
      confirmBtn.addEventListener("click", async () => {
        const settings = {
          format: modal.querySelector("#export-format").value,
          paper: modal.querySelector("#export-paper")?.value || "a4",
          orientation: modal.querySelector("#export-orientation")?.value || "portrait",
          margin: modal.querySelector("#export-margin")?.value || "normal",
        };
        setButtonLoading(confirmBtn, true);
        try {
          await runTableExport({ title, subtitle, metaLines, store, columns, rows, filename, settings, footerNotes });
          close();
        } catch (err) {
          console.error(err);
          toast(err.message || t("Gagal mengekspor data"), "error");
          setButtonLoading(confirmBtn, false);
        }
      });
    },
  });
}

/* ---------- Report export (multi-section) ---------- */

function buildReportSections({ report, stock, startDate, endDate, returns = [], expenses = [] }) {
  const s = report.summary || {};
  const summary = [
    [t("Periode"), `${startDate} — ${endDate}`],
    [t("Pendapatan"), rupiah(s.revenue)],
    [t("Pendapatan Lunas"), rupiah(s.paid_revenue)],
    [t("Omset Kotor"), rupiah(s.gross_revenue ?? 0)],
    [t("Diskon Promo"), rupiah(s.discount ?? 0)],
    [t("Omset Bersih"), rupiah(s.net_revenue ?? 0)],
    [t("Retur & Refund"), rupiah(s.returns_total ?? 0)],
    [t("Refund Pelanggan"), rupiah(s.returns_refund ?? 0)],
    [t("Ongkir Retur"), rupiah(s.returns_shipping ?? 0)],
    [t("Penjualan Bersih"), rupiah(s.sales_net ?? s.net_revenue ?? 0)],
    [t("HPP Penjualan"), rupiah(s.cogs ?? 0)],
    [t("HPP Retur Layak Jual"), rupiah(s.return_cogs ?? 0)],
    [t("HPP Bersih"), rupiah(s.cogs_net ?? s.cogs ?? 0)],
    [t("Laba Kotor"), rupiah(s.gross_profit ?? 0)],
    [t("Total Pengeluaran"), rupiah(s.expenses_total ?? 0)],
    [t("Laba Bersih"), rupiah(s.net_profit ?? 0)],
    [t("Jumlah Pesanan"), String(s.orders ?? 0)],
    [t("Perlu Diproses"), String(s.pending_orders ?? 0)],
    [t("Total Produk"), String(s.products ?? 0)],
    [t("Stok Menipis"), String(s.low_stock ?? 0)],
    [t("Stok Habis"), String(stock?.summary?.out_of_stock ?? 0)],
  ];
  const daily = {
    title: t("Penjualan Harian"),
    columns: [
      { label: t("Tanggal"), key: "date" },
      { label: t("Pesanan"), key: "orders", type: "number", align: "right" },
      { label: t("Pendapatan"), key: "revenue", type: "currency", align: "right" },
    ],
    rows: report.daily_sales || [],
  };
  const top = {
    title: t("Produk Terlaris"),
    columns: [
      { label: t("Produk"), key: "name" },
      { label: t("Jumlah"), key: "quantity", type: "number", align: "right" },
      { label: t("Pendapatan"), key: "revenue", type: "currency", align: "right" },
    ],
    rows: report.top_products || [],
  };
  const status = {
    title: t("Status Pesanan"),
    columns: [
      { label: t("Status"), key: "label" },
      { label: t("Jumlah"), key: "count", type: "number", align: "right" },
    ],
    rows: Object.entries(report.status_breakdown || {}).map(([k, v]) => ({ label: statusLabel(k), count: v })),
  };
  const returnsSection = {
    title: t("Data Retur"),
    columns: [
      { label: t("Tanggal Retur"), get: (r) => formatDate(r.return_date) },
      { label: t("No. Pesanan"), get: (r) => r.order_number || "-" },
      { label: t("Pelanggan"), get: (r) => r.customer_name || "-" },
      {
        label: t("Item Retur"),
        get: (r) => (r.items || []).map((it) => `${it.product_name}${it.variant_name ? ` (${it.variant_name})` : ""} x${it.quantity} [${t(it.condition_label || it.condition)}]`).join(", ") || "-",
      },
      { label: t("Refund"), get: (r) => Number(r.refund_amount ?? 0), type: "currency", align: "right" },
      { label: t("Ongkir Retur"), get: (r) => Number(r.shipping_cost ?? 0), type: "currency", align: "right" },
      { label: t("Total Retur"), get: (r) => Number(r.refund_amount ?? 0) + Number(r.shipping_cost ?? 0), type: "currency", align: "right" },
      { label: t("Catatan"), get: (r) => r.reason || r.notes || "-" },
    ],
    rows: returns || [],
  };
  const expensesSection = {
    title: t("Data Pengeluaran"),
    columns: [
      { label: t("Tanggal"), get: (e) => formatDate(e.expense_date) },
      { label: t("Keterangan"), key: "description" },
      { label: t("Jumlah"), get: (e) => Number(e.quantity ?? 0), type: "number", align: "right" },
      { label: t("Harga Satuan"), get: (e) => Number(e.unit_price ?? 0), type: "currency", align: "right" },
      { label: t("Total"), get: (e) => Number(e.total ?? 0), type: "currency", align: "right" },
    ],
    rows: expenses || [],
  };
  const stockSection = {
    title: t("Laporan Stok"),
    columns: [
      { label: t("Produk"), key: "name" },
      { label: "SKU", key: "sku" },
      { label: t("Kategori"), get: (p) => p.category?.name || "-" },
      { label: t("Harga"), key: "price", type: "currency", align: "right" },
      { label: t("Stok"), key: "total_stock", type: "number", align: "right" },
      { label: t("Status"), get: (p) => (p.is_active ? t("Aktif") : t("Nonaktif")) },
    ],
    rows: stock?.products || [],
  };
  return { summary, tables: [daily, top, status, returnsSection, expensesSection, stockSection] };
}

function reportFilenameSuffix(startDate, endDate) {
  return `${startDate}_${endDate}`.replace(/[^0-9A-Za-z_-]+/g, "-");
}

async function runReportExport({ report, stock, returns = [], expenses = [], startDate, endDate, store, settings }) {
  const info = storeInfo(store);
  const title = t("Laporan Penjualan");
  const period = `${startDate} — ${endDate}`;
  const built = buildReportSections({ report, stock, startDate, endDate, returns, expenses });
  const notes = policyFootNotes(store);
  const base = `laporan-penjualan-${reportFilenameSuffix(startDate, endDate)}`;
  const metaLines = [`${t("Toko")}: ${info.name}`, `${t("Periode")}: ${period}`];

  if (settings.format === "csv") {
    const lines = [];
    const add = (...cells) => lines.push(cells.map(csvEscape).join(","));
    add(t("Laporan Penjualan"));
    add(t("Toko"), info.name);
    add(t("Periode"), period);
    add(t("Dicetak"), nowStamp());
    add("");
    add(t("Ringkasan"));
    add(t("Keterangan"), t("Nilai"));
    built.summary.forEach(([k, v]) => add(k, v));
    built.tables.forEach((sec) => {
      add("");
      add(sec.title);
      add(...sec.columns.map((c) => c.label));
      sec.rows.forEach((r) => add(...sec.columns.map((c) => sheetCell(c, r))));
    });
    if (notes.length) {
      add("");
      add(t("Instruksi Pembayaran & Kebijakan Toko"));
      notes.forEach((line) => add(line));
    }
    downloadBlob(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" }), `${base}.csv`);
    toast(t("File berhasil diunduh"), "success");
    return;
  }

  if (settings.format === "xlsx") {
    const XLSX = await ensureXlsx();
    const wb = XLSX.utils.book_new();
    const append = (name, aoa, widths) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws["!cols"] = widths.map((wch) => ({ wch }));
      XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
      return ws;
    };
    const summaryAoa = [
      [title], [t("Toko"), info.name], [t("Periode"), period], [t("Dicetak"), nowStamp()],
      [], [t("Keterangan"), t("Nilai")], ...built.summary,
    ];
    if (notes.length) summaryAoa.push([], [t("Instruksi Pembayaran & Kebijakan Toko")], ...notes.map((line) => [line]));
    append(t("Ringkasan"), summaryAoa, [24, 34]);
    built.tables.forEach((sec) => {
      const aoa = [sec.columns.map((c) => c.label), ...sec.rows.map((r) => sec.columns.map((c) => sheetCell(c, r)))];
      const ws = append(sec.title, aoa, sec.columns.map((c, idx) => {
        const maxLen = Math.max(String(c.label).length, ...sec.rows.slice(0, 200).map((r) => String(displayCell(c, r)).length));
        return Math.min(40, Math.max(10, maxLen + 2));
      }));
      if (aoa.length > 1) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: aoa[0].length - 1 } }) };
    });
    XLSX.writeFile(wb, `${base}.xlsx`);
    toast(t("File berhasil diunduh"), "success");
    return;
  }

  if (settings.format === "pdf") {
    const jsPDF = await ensureJsPdf();
    const { paper, orientation, margin } = settings;
    const dims = paperDims(paper, orientation);
    const m = marginMm(paper, margin);
    const doc = new jsPDF({
      unit: "mm",
      format: [Math.min(dims.w, dims.h), Math.max(dims.w, dims.h)],
      orientation: dims.w > dims.h ? "landscape" : "portrait",
    });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    let y = drawPdfHeader(doc, { pageW, marginMm: m, store, title, subtitle: `${t("Periode")}: ${period}`, metaLines });
    const styles = { font: "helvetica", fontSize: 8, cellPadding: 2, textColor: [51, 65, 85], lineColor: [226, 232, 240], lineWidth: 0.1, overflow: "linebreak" };
    const headStyles = { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold", fontSize: 8 };
    const ensureSpace = (need) => {
      if (y + need > pageH - m - 12) { doc.addPage(); y = m + 2; }
    };
    const drawSection = (secTitle, columns, rows) => {
      if (!rows.length) return;
      ensureSpace(20);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(secTitle), m, y);
      y += 2.5;
      doc.autoTable({
        head: [columns.map((c) => pdfSafe(c.label))],
        body: rows.map((r) => columns.map((c) => pdfCell(c, r))),
        startY: y,
        margin: { left: m, right: m, top: m, bottom: m + 10 },
        styles,
        headStyles,
        alternateRowStyles: { fillColor: [248, 250, 252] },
        theme: "grid",
        columnStyles: pdfTableStyles(columns),
      });
      y = doc.lastAutoTable.finalY + 8;
    };
    ensureSpace(24);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(t("Ringkasan")), m, y);
    y += 2.5;
    doc.autoTable({
      head: [[pdfSafe(t("Keterangan")), pdfSafe(t("Nilai"))]],
      body: built.summary.map(([k, v]) => [pdfSafe(k), pdfSafe(v)]),
      startY: y,
      margin: { left: m, right: m, top: m, bottom: m + 10 },
      styles,
      headStyles,
      alternateRowStyles: { fillColor: [248, 250, 252] },
      theme: "grid",
    });
    y = doc.lastAutoTable.finalY + 8;
    built.tables.forEach((sec) => drawSection(sec.title, sec.columns, sec.rows));
    if (notes.length) {
      if (y > pageH - m - 18) { doc.addPage(); y = m + 4; }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(t("Instruksi Pembayaran & Kebijakan Toko")), m, y);
      y += 4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      notes.forEach((note) => {
        doc.splitTextToSize(pdfSafe(note), pageW - m * 2).forEach((line) => {
          if (y > pageH - m - 12) { doc.addPage(); y = m + 4; }
          doc.text(line, m, y);
          y += 3.3;
        });
        y += 1;
      });
    }
    drawPdfFooters(doc, { pageW, pageH, marginMm: m, store });
    doc.save(`${base}.pdf`);
    toast(t("File berhasil diunduh"), "success");
    return;
  }

  if (settings.format === "print") {
    const dims = paperDims(settings.paper, settings.orientation);
    const m = marginMm(settings.paper, settings.margin);
    const sectionHtml = built.tables.map((sec) => `<div class="section-table">
      <h2>${esc(sec.title)}</h2>
      ${sec.rows.length ? `<table><thead>${tableHeadHtml(sec.columns)}</thead><tbody>${tableBodyHtml(sec.columns, sec.rows)}</tbody></table>` : `<div class="empty">${esc(t("Belum ada data"))}</div>`}
    </div>`).join("");
    const summaryHtml = `<div class="summary-grid">${built.summary.map(([k, v]) => `<div class="summary-box"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
    const content = `<div class="sheet">
      <header class="doc-head">
        <div class="doc-brand">${esc(info.name)}<small>${esc([info.addr, info.contact, info.website].filter(Boolean).join(" • "))}</small></div>
        <div class="doc-title"><h1>${esc(title)}</h1><p>${esc(t("Periode"))}: ${esc(period)}</p></div>
      </header>
      ${summaryHtml}
      ${sectionHtml}
      ${notes.length ? `<div class="doc-notes"><div class="doc-notes-title">${esc(t("Instruksi Pembayaran & Kebijakan Toko"))}</div>${notes.map((line) => `<div class="doc-notes-line">${esc(line)}</div>`).join("")}</div>` : ""}
      <div class="doc-footer"><span>${esc(info.name)} • EazZy Apps</span><span>${esc(t("Dicetak"))}: ${esc(nowStamp())}</span></div>
    </div>`;
    const html = printDocumentShell({
      title: `${title} — ${info.name}`,
      pageCss: `size: ${dims.w}mm ${dims.h}mm; margin: ${m}mm;`,
      content,
    });
    if (!openPrintWindow(html)) throw new Error(t("Popup diblokir browser. Izinkan popup untuk mencetak."));
    toast(t("Dokumen siap dicetak"), "info", 2200);
    return;
  }
}

export function openReportExport({
  report,
  stock,
  returns = [],
  expenses = [],
  startDate,
  endDate,
  store = state.store,
  defaults = {},
} = {}) {
  if (!report) {
    toast(t("Belum ada data untuk diekspor"), "error");
    return;
  }
  const d = {
    format: defaults.format || "pdf",
    paper: defaults.paper || "a4",
    orientation: defaults.orientation || "portrait",
    margin: defaults.margin || "normal",
  };
  const formatOpts = `<option value="csv" ${d.format === "csv" ? "selected" : ""}>CSV (.csv)</option>
    <option value="xlsx" ${d.format === "xlsx" ? "selected" : ""}>Excel (.xlsx)</option>
    <option value="pdf" ${d.format === "pdf" ? "selected" : ""}>PDF (.pdf)</option>
    <option value="print" ${d.format === "print" ? "selected" : ""}>${esc(t("Cetak / Print"))}</option>`;
  const body = `<form id="export-form" class="stack" novalidate>
    <div class="export-intro">${esc(t("Pilih format dan pengaturan kertas sebelum ekspor atau cetak."))}</div>
    <div class="export-stats">
      <span class="badge badge-neutral">${esc(t("Periode"))}: ${esc(startDate)} — ${esc(endDate)}</span>
      <span class="badge badge-neutral">${esc(t("Jumlah Pesanan"))}: ${report.summary?.orders ?? 0}</span>
      <span class="badge badge-neutral">${esc(t("Retur"))}: ${returns.length}</span>
      <span class="badge badge-neutral">${esc(t("Pengeluaran"))}: ${expenses.length}</span>
    </div>
    <div class="field"><label class="label" for="export-format">${esc(t("Format"))} *</label><select class="select" id="export-format" required>${formatOpts}</select></div>
    <div id="export-paper-section" class="stack">
      ${paperFieldsHtml({ paperOptions: TABLE_PAPERS, paper: d.paper, orientation: d.orientation, margin: d.margin, format: d.format })}
    </div>
    <div class="export-hint" id="export-nopaper-hint">${esc(t("Pengaturan kertas hanya berlaku untuk PDF dan Cetak."))}</div>
  </form>`;
  showModal({
    title: t("Ekspor Laporan"),
    size: "modal-lg",
    body,
    footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
      <button type="button" class="btn btn-primary" id="export-confirm-btn">${icon("download", "h-4 w-4")} ${esc(t("Ekspor"))}</button>`,
    onMount(modal, close) {
      renderIcons(modal);
      modal.querySelectorAll("select").forEach((sel) => enhanceTomSelect(sel, { controlInput: null }));
      bindPaperSync(modal);
      const confirmBtn = modal.querySelector("#export-confirm-btn");
      confirmBtn.addEventListener("click", async () => {
        const settings = {
          format: modal.querySelector("#export-format").value,
          paper: modal.querySelector("#export-paper")?.value || "a4",
          orientation: modal.querySelector("#export-orientation")?.value || "portrait",
          margin: modal.querySelector("#export-margin")?.value || "normal",
        };
        setButtonLoading(confirmBtn, true);
        try {
          await runReportExport({ report, stock, returns, expenses, startDate, endDate, store, settings });
          close();
        } catch (err) {
          console.error(err);
          toast(err.message || t("Gagal mengekspor data"), "error");
          setButtonLoading(confirmBtn, false);
        }
      });
    },
  });
}

/* ---------- Order documents: invoice & payment receipt ---------- */

function docTitleFor(docType) {
  if (docType === "receipt") return state.lang === "en" ? "PAYMENT RECEIPT" : "BUKTI PEMBAYARAN";
  return state.lang === "en" ? "INVOICE" : "FAKTUR / INVOICE";
}

function orderItemMetaLines(it) {
  const lines = [];
  if (it.is_preorder) {
    const parts = [t("Pre-order")];
    if (it.preorder_days) parts.push(`${Number(it.preorder_days)} ${t("hari")}`);
    if (it.preorder_ready_at) parts.push(`${t("Perkiraan selesai")}: ${formatDate(it.preorder_ready_at)}`);
    if (it.preorder_note) parts.push(it.preorder_note);
    lines.push(parts.join(" • "));
  }
  if (it.is_physical === false) {
    if (it.non_physical_info) lines.push(`${t("Informasi untuk Pembeli")}: ${it.non_physical_info}`);
    else lines.push(t("Non-fisik"));
  }
  return lines;
}

function orderDocModel(order, store) {
  const customer = order.customer || {};
  const info = storeInfo(store);
  const hasPhysical = order.has_physical_items !== false;
  const shipAddr = hasPhysical
    ? [order.shipping_address || customer.address, order.shipping_city || customer.city, order.shipping_postal_code || customer.postal_code].filter(Boolean).join(", ")
    : "";
  const shipment = hasPhysical ? ((order.shipments || [])[(order.shipments || []).length - 1] || null) : null;
  const payment = {
    name: order.payment_method_name || "",
    type: order.payment_method_type || "",
    typeLabel: order.payment_method_type ? paymentMethodTypeLabel(order.payment_method_type) : "",
    accountName: order.payment_account_name || "",
    accountNumber: order.payment_account_number || "",
    instructions: order.payment_instructions || "",
    qrUrl: order.payment_qr_url || "",
    proofUrl: order.payment_proof_url || "",
  };
  return {
    info,
    order,
    customerName: customer.name || order.shipping_name || "-",
    customerPhone: customer.phone || order.shipping_phone || "",
    customerEmail: customer.email || "",
    shipAddr: shipAddr || "-",
    shipment,
    items: order.items || [],
    notes: order.notes || "",
    payment,
    policies: policyEntries(store),
    disclaimer: directPaymentDisclaimer(),
  };
}

function paymentLines(payment) {
  const lines = [];
  if (!payment?.name) return lines;
  lines.push(`${t("Metode Pembayaran")}: ${payment.name}${payment.typeLabel ? ` (${payment.typeLabel})` : ""}`);
  if (payment.accountName) lines.push(`${t("Atas Nama")}: ${payment.accountName}`);
  if (payment.accountNumber) lines.push(`${t("Nomor Rekening / Akun")}: ${payment.accountNumber}`);
  if (payment.instructions) lines.push(`${t("Instruksi Pembayaran")}: ${payment.instructions}`);
  if (payment.qrUrl) lines.push(t("Kode QR pembayaran tersedia di halaman toko atau pelacakan pesanan."));
  return lines;
}

function drawThermalReceipt(doc, model, width, qrData = "", qrUrl = "") {
  const pad = 4;
  const usable = width - pad * 2;
  let y = pad + 2;
  const lineH = (size) => size * 0.3528 * 1.32;
  const setStyle = (size, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(15, 23, 42);
  };
  const split = (text, maxW) => doc.splitTextToSize(pdfSafe(text ?? ""), maxW);
  const center = (text, size = 8.5, bold = false) => {
    setStyle(size, bold);
    split(text, usable).forEach((line) => { y += lineH(size); doc.text(line, width / 2, y, { align: "center" }); });
  };
  const left = (text, size = 8.5, bold = false) => {
    setStyle(size, bold);
    split(text, usable).forEach((line) => { y += lineH(size); doc.text(line, pad, y); });
  };
  const lr = (lText, rText, size = 8.5, bold = false) => {
    setStyle(size, bold);
    const lLines = split(lText, usable * 0.64);
    const rLines = split(rText, usable * 0.33);
    const count = Math.max(lLines.length, rLines.length);
    for (let i = 0; i < count; i += 1) {
      y += lineH(size);
      if (lLines[i]) doc.text(lLines[i], pad, y);
      if (rLines[i]) doc.text(rLines[i], width - pad, y, { align: "right" });
    }
  };
  const divider = () => {
    y += 1.4;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(pad, y, width - pad, y);
    doc.setLineDashPattern([], 0);
    y += 1.4;
  };

  center(model.info.name, width === 58 ? 10 : 11, true);
  if (model.info.addr) center(model.info.addr, 7.2);
  if (model.info.contact) center(model.info.contact, 7.2);
  divider();
  center(docTitleFor("receipt"), 9.5, true);
  y += 1;
  lr(`${t("Nomor")}:`, model.order.order_number, 8, true);
  lr(`${t("Tanggal")}:`, formatDate(model.order.created_at, true), 8);
  lr(`${t("Pelanggan")}:`, model.customerName, 8);
  divider();
  model.items.forEach((it) => {
    const name = `${it.product_name}${it.variant_name ? ` (${it.variant_name})` : ""}`;
    lr(name, rupiah(it.subtotal), 8.2, false);
    left(`  ${it.quantity} x ${rupiah(it.price)}`, 7.2);
    orderItemMetaLines(it).forEach((line) => left(`  ${line}`, 6.6));
  });
  divider();
  lr(t("Subtotal"), rupiah(model.order.subtotal), 8.2);
  if (Number(model.order.shipping_cost || 0) > 0) lr(t("Ongkos Kirim"), rupiah(model.order.shipping_cost), 8.2);
  if (Number(model.order.discount || 0) > 0) lr(`${t("Diskon")}${model.order.promo_code ? ` (${model.order.promo_code})` : ""}`, `- ${rupiah(model.order.discount)}`, 8.2);
  lr(t("Total"), rupiah(model.order.total), width === 58 ? 9.5 : 10.5, true);
  y += 1;
  center(paymentLabel(model.order.payment_status).toUpperCase(), 9.5, true);
  if (model.order.payment_status === "paid") center("* * * L U N A S * * *", 8.5, true);
  const payLines = paymentLines(model.payment);
  if (payLines.length) {
    divider();
    payLines.forEach((line, idx) => left(line, 7.2, idx === 0));
  }
  if (model.notes) {
    divider();
    left(`${t("Catatan")}: ${model.notes}`, 7.5);
  }
  if (model.shipment) {
    left(`${t("Kurir")}: ${model.shipment.courier}${model.shipment.tracking_number ? ` • ${model.shipment.tracking_number}` : ""} (${shipmentLabel(model.shipment.status)})`, 7.3);
  }
  if (model.policies.length) {
    divider();
    center(t("Kebijakan Toko"), 7.8, true);
    model.policies.forEach((item) => left(`${item.label}: ${item.value}`, 6.7));
  }
  if (qrData) {
    divider();
    center(t("Pindai QR untuk melacak"), 7.8, true);
    try {
      const qrSize = Math.min(usable * 0.6, 30);
      const qrX = (width - qrSize) / 2;
      y += 1.6;
      doc.addImage(qrData, "PNG", qrX, y, qrSize, qrSize);
      y += qrSize + 2;
      center(model.order.order_number, 7.4, true);
      if (qrUrl) center(qrUrl, 5.8);
    } catch {}
  }
  divider();
  left(model.disclaimer, 6.3);
  divider();
  center(t("Terima kasih telah berbelanja"), 8);
  center(model.info.name, 8, true);
  center(`${t("Dicetak")}: ${nowStamp()}`, 6.6);
  return y + pad;
}

function generateThermalReceiptPdf(jsPDF, order, store, paper, qrData = "", qrUrl = "") {
  const model = orderDocModel(order, store);
  const width = paper === "thermal58" ? 58 : 80;
  const probe = new jsPDF({ unit: "mm", format: [width, 300] });
  const used = drawThermalReceipt(probe, model, width, qrData, qrUrl);
  const height = Math.max(55, Math.ceil(used + 1));
  const doc = new jsPDF({ unit: "mm", format: [width, height] });
  drawThermalReceipt(doc, model, width, qrData, qrUrl);
  return doc;
}

function generateDocumentPdf(jsPDF, order, store, settings, docType, qrData = "", qrUrl = "") {
  if (docType === "receipt" && isThermal(settings.paper)) {
    return generateThermalReceiptPdf(jsPDF, order, store, settings.paper, qrData, qrUrl);
  }
  const model = orderDocModel(order, store);
  const dims = paperDims(settings.paper, settings.orientation);
  const m = marginMm(settings.paper, settings.margin);
  const doc = new jsPDF({
    unit: "mm",
    format: [Math.min(dims.w, dims.h), Math.max(dims.w, dims.h)],
    orientation: dims.w > dims.h ? "landscape" : "portrait",
  });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const title = docTitleFor(docType);

  // Header band
  const bandH = 30;
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, bandH, "F");
  doc.setFillColor(37, 99, 235);
  doc.rect(0, bandH - 1.6, pageW, 1.6, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(pdfSafe(model.info.name), m, 11.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  const infoLines = [model.info.addr, model.info.contact, model.info.website].filter(Boolean);
  let iy = 16;
  infoLines.forEach((line) => {
    doc.splitTextToSize(pdfSafe(line), pageW * 0.55).slice(0, 1).forEach((l) => { doc.text(l, m, iy); iy += 3.4; });
  });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(pageW < 170 ? 13 : 16);
  doc.setTextColor(255, 255, 255);
  doc.text(pdfSafe(title), pageW - m, 12, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(pdfSafe(`${t("Nomor")}: ${model.order.order_number}`), pageW - m, 18, { align: "right" });
  doc.text(pdfSafe(formatDate(model.order.created_at, true)), pageW - m, 22.6, { align: "right" });

  // Bill to & meta
  let y = bandH + 9;
  const colW = (pageW - m * 2 - 8) / 2;
  const leftX = m;
  const rightX = pageW - m;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(pdfSafe(docType === "receipt" ? t("Dibayarkan oleh") : t("Ditagihkan kepada")), leftX, y);
  doc.text(pdfSafe(t("Informasi Dokumen")), rightX, y, { align: "right" });
  y += 4.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafe(model.customerName), leftX, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const custLines = [];
  if (model.customerPhone) custLines.push(model.customerPhone);
  if (model.customerEmail) custLines.push(model.customerEmail);
  if (model.shipAddr && model.shipAddr !== "-") custLines.push(model.shipAddr);
  let ly = y;
  custLines.forEach((line) => {
    doc.splitTextToSize(pdfSafe(line), colW).slice(0, 3).forEach((l) => { ly += 3.4; doc.text(l, leftX, ly); });
  });
  let ry = y;
  [
    [t("Status Pesanan"), orderStatusLabel(model.order.status, model.order)],
    [t("Pembayaran"), paymentLabel(model.order.payment_status)],
    ...(model.order.source ? [[t("Sumber"), model.order.source === "storefront" ? t("Toko Online") : t("Manual")]] : []),
  ].forEach(([k, v]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafe(k), rightX - 34, ry, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(v), rightX, ry, { align: "right" });
    ry += 3.8;
  });
  y = Math.max(ly, ry) + 4;

  // Items table
  if (y > pageH - m - 45) { doc.addPage(); y = m + 2; }
  const items = model.items.map((it, idx) => [
    String(idx + 1),
    [`${it.product_name}${it.variant_name ? ` (${it.variant_name})` : ""}`, ...orderItemMetaLines(it)].join("\n"),
    String(it.quantity),
    rupiah(it.price),
    rupiah(it.subtotal),
  ]);
  doc.autoTable({
    head: [[pdfSafe("No"), pdfSafe(t("Item")), pdfSafe("Qty"), pdfSafe(t("Harga")), pdfSafe(t("Subtotal"))]],
    body: items.map((row) => row.map((c) => pdfSafe(c))),
    startY: y,
    margin: { left: m, right: m, top: m, bottom: m + 12 },
    styles: { font: "helvetica", fontSize: pageW < 170 ? 7.5 : 8.5, cellPadding: 2, textColor: [51, 65, 85], lineColor: [226, 232, 240], lineWidth: 0.1, overflow: "linebreak" },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold", fontSize: pageW < 170 ? 7.5 : 8.5 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    theme: "grid",
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      2: { cellWidth: 12, halign: "right" },
      3: { cellWidth: pageW < 170 ? 22 : 28, halign: "right" },
      4: { cellWidth: pageW < 170 ? 24 : 30, halign: "right" },
    },
  });
  y = doc.lastAutoTable.finalY + 6;

  // Totals box + payment status
  const boxW = Math.min(74, pageW - m * 2);
  const boxH = 8 + (Number(model.order.shipping_cost || 0) > 0 ? 4.5 : 0) + (Number(model.order.discount || 0) > 0 ? 4.5 : 0) + 6;
  if (y + boxH > pageH - m - 22) { doc.addPage(); y = m + 4; }
  const tx = pageW - m - boxW;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  let ty = y + 3.5;
  const totalRow = (label, val, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 10 : 8.5);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(pdfSafe(label), tx, ty);
    doc.text(pdfSafe(val), pageW - m, ty, { align: "right" });
    ty += bold ? 5.5 : 4.5;
  };
  totalRow(t("Subtotal"), rupiah(model.order.subtotal));
  if (Number(model.order.shipping_cost || 0) > 0) totalRow(t("Ongkos Kirim"), rupiah(model.order.shipping_cost));
  if (Number(model.order.discount || 0) > 0) totalRow(`${t("Diskon")}${model.order.promo_code ? ` (${model.order.promo_code})` : ""}`, `- ${rupiah(model.order.discount)}`);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(tx, ty - 2.4, pageW - m, ty - 2.4);
  ty += 1.6;
  totalRow(t("Total"), rupiah(model.order.total), true);

  // Payment status badge (left of totals)
  const paid = model.order.payment_status === "paid";
  const badgeColor = paid ? [5, 150, 105] : model.order.payment_status === "refunded" ? [100, 116, 139] : [217, 119, 6];
  doc.setFillColor(...badgeColor);
  const badgeText = paid ? (state.lang === "en" ? "PAID" : "LUNAS") : paymentLabel(model.order.payment_status).toUpperCase();
  doc.roundedRect(m, y, Math.min(58, boxW - 2), 9, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(pdfSafe(badgeText), m + Math.min(58, boxW - 2) / 2, y + 6, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(pdfSafe(`${t("Pembayaran")}: ${paymentLabel(model.order.payment_status)}`), m, y + 14.5);

  y = Math.max(ty + 2, y + 18);
  const payLines = paymentLines(model.payment);
  if (payLines.length) {
    if (y > pageH - m - 24) { doc.addPage(); y = m + 4; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(t("Instruksi Pembayaran")), m, y);
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(51, 65, 85);
    payLines.forEach((line) => {
      doc.splitTextToSize(pdfSafe(line), pageW - m * 2).forEach((part) => {
        if (y > pageH - m - 12) { doc.addPage(); y = m + 4; }
        doc.text(part, m, y);
        y += 3.7;
      });
      y += 0.8;
    });
    y += 1.5;
  }
  if (model.notes) {
    if (y > pageH - m - 20) { doc.addPage(); y = m + 4; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafe(t("Catatan")), m, y);
    y += 3.6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.splitTextToSize(pdfSafe(model.notes), pageW - m * 2).forEach((line) => {
      if (y > pageH - m - 14) { doc.addPage(); y = m + 4; }
      doc.text(line, m, y);
      y += 3.8;
    });
  }
  if (model.shipment) {
    if (y > pageH - m - 16) { doc.addPage(); y = m + 4; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafe(t("Pengiriman")), m, y);
    y += 3.6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const shipLine = `${model.shipment.courier}${model.shipment.tracking_number ? ` • ${model.shipment.tracking_number}` : ""} • ${shipmentLabel(model.shipment.status)}`;
    doc.text(pdfSafe(shipLine), m, y);
    y += 4;
  }
  if (model.policies.length) {
    if (y > pageH - m - 24) { doc.addPage(); y = m + 4; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(t("Kebijakan Toko")), m, y);
    y += 4;
    model.policies.forEach((item) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafe(`${item.label}:`), m, y);
      y += 3.4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      doc.setTextColor(51, 65, 85);
      doc.splitTextToSize(pdfSafe(item.value), pageW - m * 2).forEach((line) => {
        if (y > pageH - m - 12) { doc.addPage(); y = m + 4; }
        doc.text(line, m, y);
        y += 3.6;
      });
      y += 1.2;
    });
    y += 1;
  }
  if (qrData) {
    if (y > pageH - m - 44) { doc.addPage(); y = m + 4; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(t("Pindai QR untuk melacak")), m, y);
    y += 3.5;
    try {
      doc.addImage(qrData, "PNG", m, y, 28, 28);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(`${t("Nomor")}: ${model.order.order_number}`), m + 32, y + 5);
      if (qrUrl) {
        doc.setFont("helvetica", "normal");
        doc.setTextColor(71, 85, 105);
        doc.splitTextToSize(pdfSafe(qrUrl), pageW - m * 2 - 34).slice(0, 4).forEach((line, i) => {
          doc.text(line, m + 32, y + 10 + i * 4);
        });
      }
      y += 32;
    } catch { y += 2; }
  }
  if (y > pageH - m - 20) { doc.addPage(); y = m + 4; }
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.splitTextToSize(pdfSafe(model.disclaimer), pageW - m * 2).forEach((line) => {
    if (y > pageH - m - 12) { doc.addPage(); y = m + 4; }
    doc.text(line, m, y);
    y += 3.2;
  });
  y += 2;
  if (y < pageH - m - 10) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafe(`${t("Terima kasih telah berbelanja di")} ${model.info.name}`), pageW / 2, y + 3, { align: "center" });
  }
  drawPdfFooters(doc, { pageW, pageH, marginMm: m, store });
  return doc;
}

function buildInvoiceLikePrintHtml(order, store, settings, docType, qrData = "", qrUrl = "") {
  const model = orderDocModel(order, store);
  const dims = paperDims(settings.paper, settings.orientation);
  const m = marginMm(settings.paper, settings.margin);
  const title = docTitleFor(docType);
  const itemsRows = model.items.map((it, idx) => `<tr>
    <td class="center">${idx + 1}</td>
    <td>${esc(it.product_name)}${it.variant_name ? ` <span class="muted">(${esc(it.variant_name)})</span>` : ""}${orderItemMetaLines(it).map((line) => `<div class="muted" style="font-size:9px;white-space:pre-line">${esc(line)}</div>`).join("")}</td>
    <td class="right">${it.quantity}</td>
    <td class="right">${esc(rupiah(it.price))}</td>
    <td class="right">${esc(rupiah(it.subtotal))}</td>
  </tr>`).join("");
  const totalsRows = [
    `<tr><td>${esc(t("Subtotal"))}</td><td class="right">${esc(rupiah(order.subtotal))}</td></tr>`,
    Number(order.shipping_cost || 0) > 0 ? `<tr><td>${esc(t("Ongkos Kirim"))}</td><td class="right">${esc(rupiah(order.shipping_cost))}</td></tr>` : "",
    Number(order.discount || 0) > 0 ? `<tr><td>${esc(t("Diskon"))}${order.promo_code ? ` (${esc(order.promo_code)})` : ""}</td><td class="right">- ${esc(rupiah(order.discount))}</td></tr>` : "",
    `<tr class="total-row"><td>${esc(t("Total"))}</td><td class="right">${esc(rupiah(order.total))}</td></tr>`,
  ].join("");
  const paid = order.payment_status === "paid";
  const badgeClass = paid ? "paid" : order.payment_status === "refunded" ? "refunded" : "unpaid";
  const badgeText = paid ? (state.lang === "en" ? "PAID" : "LUNAS") : paymentLabel(order.payment_status);
  const payLines = paymentLines(model.payment);
  const paymentHtml = payLines.length ? `<div class="inv-section">
    <div class="inv-section-title">${esc(t("Instruksi Pembayaran"))}</div>
    ${model.payment.qrUrl ? `<img class="inv-qr" src="${esc(absoluteMediaUrl(model.payment.qrUrl))}" alt="${esc(t("Kode QR Pembayaran"))}">` : ""}
    <div class="inv-prea">${esc(payLines.join("\n"))}</div>
  </div>` : "";
  const policiesHtml = model.policies.length ? `<div class="inv-section">
    <div class="inv-section-title">${esc(t("Kebijakan Toko"))}</div>
    ${model.policies.map((item) => `<div class="inv-policy"><strong>${esc(item.label)}</strong><div class="inv-prea">${esc(item.value)}</div></div>`).join("")}
  </div>` : "";
  const trackQrHtml = qrData ? `<div class="inv-section inv-track-qr">
    <div class="inv-track-qr-info">
      <div class="inv-section-title">${esc(t("Pindai QR untuk melacak"))}</div>
      <div class="inv-prea">${esc(t("Pindai QR ini dengan kamera smartphone untuk membuka halaman pelacakan pesanan."))}<br><strong>${esc(order.order_number)}</strong>${qrUrl ? `<br>${esc(qrUrl)}` : ""}</div>
    </div>
    <img class="inv-track-qr-img" src="${esc(qrData)}" alt="${esc(t("QR Lacak Pesanan"))}">
  </div>` : "";
  const content = `<div class="sheet invoice-sheet">
    <div class="inv-band">
      <div>
        <div class="inv-store">${esc(model.info.name)}</div>
        <div class="inv-store-info">${esc([model.info.addr, model.info.contact, model.info.website].filter(Boolean).join(" • "))}</div>
      </div>
      <div class="inv-head-right">
        <div class="inv-title">${esc(title)}</div>
        <div>${esc(t("Nomor"))}: <strong>${esc(order.order_number)}</strong></div>
        <div>${esc(formatDate(order.created_at, true))}</div>
      </div>
    </div>
    <div class="inv-info">
      <div>
        <div class="inv-label">${esc(docType === "receipt" ? t("Dibayarkan oleh") : t("Ditagihkan kepada"))}</div>
        <div class="strong" style="font-size:12px">${esc(model.customerName)}</div>
        ${model.customerPhone ? `<div>${esc(model.customerPhone)}</div>` : ""}
        ${model.customerEmail ? `<div>${esc(model.customerEmail)}</div>` : ""}
        ${model.shipAddr && model.shipAddr !== "-" ? `<div>${esc(model.shipAddr)}</div>` : ""}
      </div>
      <div style="text-align:right">
        <div><span class="muted">${esc(t("Status Pesanan"))}:</span> <strong>${esc(orderStatusLabel(order.status, order))}</strong></div>
        <div><span class="muted">${esc(t("Pembayaran"))}:</span> <strong>${esc(paymentLabel(order.payment_status))}</strong></div>
        ${order.source ? `<div><span class="muted">${esc(t("Sumber"))}:</span> <strong>${esc(order.source === "storefront" ? t("Toko Online") : t("Manual"))}</strong></div>` : ""}
      </div>
    </div>
    <table class="items-table">
      <thead><tr><th class="center" style="width:32px">No</th><th>${esc(t("Item"))}</th><th class="right" style="width:60px">Qty</th><th class="right" style="width:110px">${esc(t("Harga"))}</th><th class="right" style="width:120px">${esc(t("Subtotal"))}</th></tr></thead>
      <tbody>${itemsRows}</tbody>
    </table>
    <div class="inv-bottom">
      <div class="inv-status">
        <div class="status-badge ${badgeClass}">${esc(badgeText)}</div>
        ${model.notes ? `<div class="doc-note"><strong>${esc(t("Catatan"))}:</strong> ${esc(model.notes)}</div>` : ""}
        ${model.shipment ? `<div class="doc-note"><strong>${esc(t("Pengiriman"))}:</strong> ${esc(model.shipment.courier)}${model.shipment.tracking_number ? ` • ${esc(model.shipment.tracking_number)}` : ""} (${esc(shipmentLabel(model.shipment.status))})</div>` : ""}
      </div>
      <table class="totals-table">${totalsRows}</table>
    </div>
    ${paymentHtml}
    ${policiesHtml}
    ${trackQrHtml}
    <div class="inv-disclaimer">${esc(model.disclaimer)}</div>
    <div class="thanks">${esc(t("Terima kasih telah berbelanja di"))} ${esc(model.info.name)}</div>
    <div class="doc-footer"><span>${esc(model.info.name)} • EazZy Apps</span><span>${esc(t("Dicetak"))}: ${esc(nowStamp())}</span></div>
  </div>`;
  const bodyCss = `
    .inv-band { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; background: #0f172a; color: #fff; margin: -26px -26px 18px; padding: 22px 26px; border-bottom: 4px solid #2563eb; }
    .inv-store { font-size: 19px; font-weight: 800; }
    .inv-store-info { font-size: 10px; color: #cbd5e1; margin-top: 4px; line-height: 1.5; max-width: 420px; }
    .inv-head-right { text-align: right; font-size: 10.5px; color: #cbd5e1; line-height: 1.6; }
    .inv-title { font-size: 19px; font-weight: 800; color: #fff; letter-spacing: .04em; margin-bottom: 2px; }
    .inv-info { display: flex; justify-content: space-between; gap: 24px; font-size: 11px; color: #334155; margin-bottom: 16px; line-height: 1.55; }
    .inv-label { font-size: 9px; text-transform: uppercase; letter-spacing: .05em; color: #64748b; margin-bottom: 3px; font-weight: 700; }
    .items-table th { background: #2563eb; }
    .items-table td { font-size: 10.5px; }
    .inv-bottom { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; margin-top: 14px; }
    .inv-status { flex: 1; }
    .status-badge { display: inline-block; font-size: 12px; font-weight: 800; letter-spacing: .06em; padding: 6px 14px; border-radius: 7px; color: #fff; margin-bottom: 8px; }
    .status-badge.paid { background: #059669; }
    .status-badge.unpaid { background: #d97706; }
    .status-badge.refunded { background: #64748b; }
    .totals-table { width: 300px; max-width: 46%; font-size: 11px; }
    .totals-table td { border: 0; padding: 4px 0; background: transparent !important; }
    .totals-table .total-row td { font-size: 14px; font-weight: 800; border-top: 2px solid #0f172a; padding-top: 7px; color: #0f172a; }
    .inv-section { margin-top: 14px; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; max-width: 100%; }
    .inv-section-title { font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #0f172a; margin-bottom: 6px; }
    .inv-policy { margin-top: 5px; font-size: 9.5px; color: #334155; }
    .inv-policy strong { display: block; color: #0f172a; font-size: 9px; }
    .inv-prea { font-size: 9.5px; line-height: 1.5; color: #334155; white-space: pre-line; }
    .inv-qr { display: block; width: 120px; height: auto; margin-bottom: 7px; border: 1px solid #e2e8f0; border-radius: 6px; background: #fff; padding: 4px; }
    .inv-track-qr { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
    .inv-track-qr-info { flex: 1; text-align: left; }
    .inv-track-qr-img { width: 96px; height: 96px; flex: none; border: 1px solid #e2e8f0; border-radius: 6px; background: #fff; padding: 4px; }
    .inv-disclaimer { margin-top: 12px; font-size: 8.5px; line-height: 1.5; color: #64748b; font-style: italic; }
    .thanks { text-align: center; font-size: 10.5px; color: #64748b; font-style: italic; margin-top: 20px; }
    @media print { .inv-band { margin: 0 0 16px; padding: 18px 20px; } .sheet { padding: 0 !important; } .inv-band { margin-left: 0; margin-right: 0; } .inv-section { page-break-inside: avoid; } }
  `;
  return printDocumentShell({
    title: `${title} ${order.order_number} — ${model.info.name}`,
    pageCss: `size: ${dims.w}mm ${dims.h}mm; margin: ${m}mm;`,
    bodyCss,
    content,
  });
}

function buildThermalReceiptPrintHtml(order, store, settings, qrData = "", qrUrl = "") {
  const model = orderDocModel(order, store);
  const width = settings.paper === "thermal58" ? 58 : 80;
  const itemsHtml = model.items.map((it) => `<div class="r-item">
    <div class="r-row"><span>${esc(it.product_name)}${it.variant_name ? ` (${esc(it.variant_name)})` : ""}</span><span>${esc(rupiah(it.subtotal))}</span></div>
    <div class="r-sub">${it.quantity} x ${esc(rupiah(it.price))}</div>
    ${orderItemMetaLines(it).map((line) => `<div class="r-sub" style="white-space:pre-line">${esc(line)}</div>`).join("")}
  </div>`).join("");
  const content = `<div class="sheet receipt-sheet" style="max-width:${width}mm">
    <div class="r-center r-store">${esc(model.info.name)}</div>
    ${model.info.addr ? `<div class="r-center r-small">${esc(model.info.addr)}</div>` : ""}
    ${model.info.contact ? `<div class="r-center r-small">${esc(model.info.contact)}</div>` : ""}
    <div class="r-divider"></div>
    <div class="r-center r-title">${esc(docTitleFor("receipt"))}</div>
    <div class="r-row"><span>${esc(t("Nomor"))}:</span><strong>${esc(order.order_number)}</strong></div>
    <div class="r-row"><span>${esc(t("Tanggal"))}:</span><span>${esc(formatDate(order.created_at, true))}</span></div>
    <div class="r-row"><span>${esc(t("Pelanggan"))}:</span><span>${esc(model.customerName)}</span></div>
    <div class="r-divider"></div>
    ${itemsHtml || `<div class="r-small">${esc(t("Belum ada data"))}</div>`}
    <div class="r-divider"></div>
    <div class="r-row"><span>${esc(t("Subtotal"))}</span><span>${esc(rupiah(order.subtotal))}</span></div>
    ${Number(order.shipping_cost || 0) > 0 ? `<div class="r-row"><span>${esc(t("Ongkos Kirim"))}</span><span>${esc(rupiah(order.shipping_cost))}</span></div>` : ""}
    ${Number(order.discount || 0) > 0 ? `<div class="r-row"><span>${esc(t("Diskon"))}${order.promo_code ? ` (${esc(order.promo_code)})` : ""}</span><span>- ${esc(rupiah(order.discount))}</span></div>` : ""}
    <div class="r-row r-total"><span>${esc(t("Total"))}</span><span>${esc(rupiah(order.total))}</span></div>
    <div class="r-center r-status">${esc(paymentLabel(order.payment_status).toUpperCase())}</div>
    ${order.payment_status === "paid" ? `<div class="r-center r-lunas">* * * L U N A S * * *</div>` : ""}
    ${payLines.length ? `<div class="r-divider"></div>${payLines.map((line, idx) => `<div class="r-small ${idx === 0 ? "strong" : ""}" style="white-space:pre-line">${esc(line)}</div>`).join("")}` : ""}
    ${model.notes ? `<div class="r-divider"></div><div class="r-small">${esc(t("Catatan"))}: ${esc(model.notes)}</div>` : ""}
    ${model.shipment ? `<div class="r-small">${esc(t("Kurir"))}: ${esc(model.shipment.courier)}${model.shipment.tracking_number ? ` • ${esc(model.shipment.tracking_number)}` : ""} (${esc(shipmentLabel(model.shipment.status))})</div>` : ""}
    ${model.policies.length ? `<div class="r-divider"></div><div class="r-center r-small strong">${esc(t("Kebijakan Toko"))}</div>${model.policies.map((item) => `<div class="r-small" style="white-space:pre-line"><strong>${esc(item.label)}:</strong> ${esc(item.value)}</div>`).join("")}` : ""}
    ${qrData ? `<div class="r-divider"></div><div class="r-center r-small strong">${esc(t("Pindai QR untuk melacak"))}</div><div class="r-center" style="margin:5px 0"><img src="${esc(qrData)}" alt="${esc(t("QR Lacak Pesanan"))}" style="width:110px;height:110px;object-fit:contain"></div><div class="r-center r-tiny"><strong>${esc(order.order_number)}</strong></div>` : ""}
    <div class="r-divider"></div>
    <div class="r-small" style="font-style:italic;white-space:pre-line">${esc(model.disclaimer)}</div>
    <div class="r-divider"></div>
    <div class="r-center r-small">${esc(t("Terima kasih telah berbelanja"))}</div>
    <div class="r-center r-small strong">${esc(model.info.name)}</div>
    <div class="r-center r-tiny">${esc(t("Dicetak"))}: ${esc(nowStamp())}</div>
  </div>`;
  const bodyCss = `
    body { background: #e2e8f0; }
    .receipt-sheet { padding: 14px 16px; font-size: 12px; line-height: 1.45; color: #0f172a; }
    .r-center { text-align: center; }
    .r-store { font-weight: 800; font-size: 15px; }
    .r-small { font-size: 10.5px; color: #334155; }
    .r-tiny { font-size: 9px; color: #64748b; margin-top: 3px; }
    .r-title { font-weight: 800; font-size: 13px; letter-spacing: .04em; margin: 4px 0; }
    .r-divider { border-top: 1px dashed #64748b; margin: 8px 0; }
    .r-row { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
    .r-row > span:first-child { flex: 1; }
    .r-row > span:last-child, .r-row > strong:last-child { white-space: nowrap; text-align: right; }
    .r-item { margin-bottom: 5px; }
    .r-sub { font-size: 10px; color: #64748b; padding-left: 8px; }
    .r-total { font-weight: 800; font-size: 14px; margin-top: 3px; }
    .r-status { font-weight: 800; font-size: 12px; margin-top: 8px; letter-spacing: .04em; }
    .r-lunas { font-weight: 800; letter-spacing: .12em; margin-top: 2px; }
    @media print { .receipt-sheet { padding: 0; max-width: none !important; } body { background: #fff; } }
  `;
  return printDocumentShell({
    title: `${docTitleFor("receipt")} ${order.order_number} — ${model.info.name}`,
    pageCss: `size: ${width}mm 297mm; margin: 4mm;`,
    bodyCss,
    content,
  });
}

async function runOrderDocument({ order, store, docType, settings }) {
  const base = safeFilename(`${docType === "receipt" ? "bukti-pembayaran" : "faktur"}-${order.order_number}`);
  const trackUrl = `${location.origin}/lacak?q=${encodeURIComponent(order.order_number)}`;
  let qrData = "";
  if (store?.is_online !== false) {
    try { qrData = await qrDataUrl(trackUrl, 360); } catch { qrData = ""; }
  }
  if (settings.format === "pdf") {
    const jsPDF = await ensureJsPdf();
    const doc = generateDocumentPdf(jsPDF, order, store, settings, docType, qrData, trackUrl);
    doc.save(`${base}.pdf`);
    toast(t("File berhasil diunduh"), "success");
    return;
  }
  if (settings.format === "print") {
    const html = (docType === "receipt" && isThermal(settings.paper))
      ? buildThermalReceiptPrintHtml(order, store, settings, qrData, trackUrl)
      : buildInvoiceLikePrintHtml(order, store, settings, docType, qrData, trackUrl);
    if (!openPrintWindow(html)) throw new Error(t("Popup diblokir browser. Izinkan popup untuk mencetak."));
    toast(t("Dokumen siap dicetak"), "info", 2200);
    return;
  }
}

export function openOrderDocumentModal({ order, store = state.store, docType = "invoice" } = {}) {
  if (!order) return;
  let currentType = docType === "receipt" ? "receipt" : "invoice";
  const defaultsFor = (type) => (type === "receipt"
    ? { format: "pdf", paper: "thermal80", orientation: "portrait", margin: "narrow" }
    : { format: "pdf", paper: "a4", orientation: "portrait", margin: "normal" });
  const buildBody = () => {
    const d = defaultsFor(currentType);
    return `<form id="order-doc-form" class="stack" novalidate>
      <div class="export-intro">${esc(t("Pilih jenis dokumen, format, dan pengaturan kertas sebelum ekspor atau cetak."))}</div>
      <div class="export-stats">
        <span class="badge badge-neutral">${esc(t("Nomor"))}: ${esc(order.order_number)}</span>
        <span class="badge ${order.payment_status === "paid" ? "badge-success" : "badge-warning"}">${esc(paymentLabel(order.payment_status))}</span>
      </div>
      <div class="form-grid">
        <div class="field"><label class="label" for="order-doc-type">${esc(t("Dokumen"))} *</label><select class="select" id="order-doc-type" required>
          <option value="invoice" ${currentType === "invoice" ? "selected" : ""}>${esc(t("Faktur / Invoice"))}</option>
          <option value="receipt" ${currentType === "receipt" ? "selected" : ""}>${esc(t("Bukti Pembayaran"))}</option>
        </select></div>
        <div class="field"><label class="label" for="export-format">${esc(t("Format"))} *</label><select class="select" id="export-format" required>
          <option value="pdf" ${d.format === "pdf" ? "selected" : ""}>PDF (.pdf)</option>
          <option value="print" ${d.format === "print" ? "selected" : ""}>${esc(t("Cetak / Print"))}</option>
        </select></div>
      </div>
      <div id="export-paper-section" class="stack">
        ${paperFieldsHtml({ paperOptions: DOC_PAPERS[currentType], paper: d.paper, orientation: d.orientation, margin: d.margin, format: d.format })}
      </div>
      <div class="export-note">${esc(t("Faktur cocok untuk kertas A4/F4 portrait. Bukti pembayaran default kertas thermal 80 mm; pilih A5/A4 untuk format lembaran."))}</div>
    </form>`;
  };
  showModal({
    title: currentType === "receipt" ? t("Bukti Pembayaran") : t("Faktur / Invoice"),
    size: "modal-lg",
    body: buildBody(),
    footer: `<button type="button" class="btn btn-secondary" data-modal-close>${esc(t("Batal"))}</button>
      <button type="button" class="btn btn-primary" id="export-confirm-btn">${icon("download", "h-4 w-4")} ${esc(t("Ekspor"))}</button>`,
    onMount(modal, close) {
      renderIcons(modal);
      modal.querySelectorAll("select").forEach((sel) => enhanceTomSelect(sel, { controlInput: null }));
      const typeEl = modal.querySelector("#order-doc-type");
      const paperEl = modal.querySelector("#export-paper");
      const paperFormat = modal.querySelector("#export-paper-format");
      const applyDefaults = (type) => {
        const d = defaultsFor(type);
        currentType = type;
        const opts = DOC_PAPERS[type].map((k) => ({ value: k, label: PAPER_SIZES[k].label }));
        setTomSelectOptions(paperEl, opts, { value: d.paper, disabled: false });
        setSelectValue(modal.querySelector("#export-orientation"), d.orientation);
        setSelectValue(modal.querySelector("#export-margin"), d.margin);
        paperFormat.value = type;
        modal.querySelector(".modal-head h3").textContent = type === "receipt" ? t("Bukti Pembayaran") : t("Faktur / Invoice");
      };
      // Re-bind paper sync after type changes by recreating listeners via custom handler
      const formatEl = modal.querySelector("#export-format");
      const paperSec = modal.querySelector("#export-paper-section");
      const hint = modal.querySelector("#export-paper-hint");
      const confirmBtn = modal.querySelector("#export-confirm-btn");
      const sync = () => {
        const fmt = formatEl.value;
        const usesPaper = fmt === "pdf" || fmt === "print";
        paperSec.classList.toggle("hidden", !usesPaper);
        const orientEl = modal.querySelector("#export-orientation");
        const marginEl = modal.querySelector("#export-margin");
        const thermalNow = isThermal(paperEl.value);
        if (thermalNow) {
          setSelectValue(orientEl, "portrait");
          setSelectValue(marginEl, "narrow");
        }
        setSelectDisabled(orientEl, thermalNow);
        setSelectDisabled(marginEl, thermalNow);
        const setting = thermalNow
          ? `${PAPER_SIZES[paperEl.value].label} • ${t("Portrait")} • ${t("Margin")} 4 mm`
          : `${PAPER_SIZES[paperEl.value].label} • ${t(orientEl.value === "landscape" ? "Landscape" : "Portrait")} • ${t(MARGINS[marginEl.value]?.label || "Normal (12 mm)")}`;
        hint.textContent = setting;
        confirmBtn.innerHTML = `${icon(fmt === "print" ? "printer" : "download", "h-4 w-4")} ${esc(fmt === "print" ? t("Cetak Sekarang") : t("Ekspor"))}`;
        if (window.lucide) window.lucide.createIcons({ attrs: { "aria-hidden": "true" } });
      };
      typeEl.addEventListener("change", () => { applyDefaults(typeEl.value); sync(); });
      formatEl.addEventListener("change", sync);
      [paperEl, modal.querySelector("#export-orientation"), modal.querySelector("#export-margin")].forEach((el) => el.addEventListener("change", sync));
      sync();
      confirmBtn.addEventListener("click", async () => {
        const settings = {
          format: formatEl.value,
          paper: paperEl.value,
          orientation: modal.querySelector("#export-orientation").value,
          margin: modal.querySelector("#export-margin").value,
        };
        const type = typeEl.value;
        setButtonLoading(confirmBtn, true);
        try {
          await runOrderDocument({ order, store, docType: type, settings });
          close();
        } catch (err) {
          console.error(err);
          toast(err.message || t("Gagal mengekspor data"), "error");
          setButtonLoading(confirmBtn, false);
        }
      });
    },
  });
}
