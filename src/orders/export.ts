import type { OrderSnapshot } from "./session.ts";

const title = "Demo Wholesale Order";
const disclaimer = "Demo only. Not a GST invoice or proof of payment.";

function confirmedDetails(order: OrderSnapshot) {
  if (order.status !== "confirmed" || !order.confirmation || !order.items.length) {
    throw new Error("Confirm a nonempty order before downloading it.");
  }
  return order.confirmation;
}

function money(paise: number) {
  return Math.floor(paise / 100) + "." + String(paise % 100).padStart(2, "0");
}

function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function orderCsv(order: OrderSnapshot) {
  const { reference, confirmedAt } = confirmedDetails(order);
  const rows = [
    ["Document", title],
    ["Notice", disclaimer],
    ["Order reference", reference],
    ["Confirmed at (UTC)", confirmedAt],
    ["Order status", "Confirmed"],
    [],
    ["Product", "Brand", "Pack size", "SKU", "Quantity", "Unit price (INR)", "Line total (INR)"],
    ...order.items.map((item) => [
      item.name, item.brand, item.pack, item.sku, item.quantity,
      money(item.unitPricePaise), money(item.lineTotalPaise),
    ]),
    ["Grand total (INR)", "", "", "", "", "", money(order.totalPaise)],
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// The demo catalogue's printable fields use ASCII, as do the PDF operators and byte offsets.
function pdfText(value: string) {
  return value.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, (character) => "\\" + character);
}

function line(value: string, x: number, y: number, size = 10, bold = false) {
  return `BT /${bold ? "F2" : "F1"} ${size} Tf ${x} ${y} Td (${pdfText(value)}) Tj ET`;
}

function separator(y: number) {
  return `0.84 0.86 0.88 RG 40 ${y} m 555 ${y} l S`;
}

function orderPage(order: OrderSnapshot, page: number, totalPages: number, start: number, pageSize: number) {
  const { reference, confirmedAt } = confirmedDetails(order);
  const content = [
    "0.10 0.17 0.22 rg",
    line(title, 40, 784, 26, true),
    line(disclaimer, 40, 758, 10),
    line("Reference  " + reference, 40, 724),
    line("Confirmed at  " + confirmedAt.replace("T", " ").replace("Z", " UTC"), 40, 707),
    line("Status  Confirmed", 40, 690, 10, true),
    "0.93 0.96 0.96 rg 40 627 515 28 re f 0.10 0.17 0.22 rg",
    line("Product / pack", 49, 637, 9, true),
    line("SKU", 283, 637, 9, true),
    line("Qty", 369, 637, 9, true),
    line("Price (INR)", 418, 637, 9, true),
    line("Total (INR)", 491, 637, 9, true),
  ];
  let y = 610;
  for (const item of order.items.slice(start, start + pageSize)) {
    content.push(
      line(item.name, 49, y, 10, true),
      line(item.brand + " / " + item.pack, 49, y - 12, 8),
      line(item.sku, 283, y),
      line(String(item.quantity), 369, y),
      line(money(item.unitPricePaise), 418, y),
      line(money(item.lineTotalPaise), 491, y),
      separator(y - 18),
    );
    y -= 28;
  }
  if (page === totalPages) {
    content.push(line("Grand total (INR)", 330, y - 12, 11, true));
    content.push(line(money(order.totalPaise), 491, y - 12, 11, true));
  }
  content.push(separator(56), line("Page " + page + " of " + totalPages, 40, 37, 9));
  return content.join("\n") + "\n";
}

export function orderPdf(order: OrderSnapshot) {
  confirmedDetails(order);
  const pageSize = 18;
  const pageCount = Math.ceil(order.items.length / pageSize);
  const pageIds = Array.from({ length: pageCount }, (_, index) => 5 + 2 * index);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pageCount} /Kids [${pageIds.map((id) => id + " 0 R").join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  for (const [index, pageId] of pageIds.entries()) {
    const stream = orderPage(order, index + 1, pageCount, index * pageSize, pageSize);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    );
  }
  let document = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = document.length;
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = document.length;
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  document += offsets.map((offset) => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(document);
}

export function downloadOrder(order: OrderSnapshot, format: "pdf" | "csv") {
  const { reference } = confirmedDetails(order);
  const blob = format === "pdf"
    ? new Blob([orderPdf(order)], { type: "application/pdf" })
    : new Blob(["\uFEFF", orderCsv(order)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = reference + "." + format;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
