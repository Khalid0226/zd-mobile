// ---------------------------------------------------------------
// ZD MOBILE - Tax Invoice (email HTML + PDF attachment)
// ---------------------------------------------------------------

const resolveEmailLogoUrl = () => {
  const direct = String(process.env.INVOICE_LOGO_URL || "").trim();
  if (direct) return direct;

  const baseUrl = String(
    process.env.FRONTEND_URL || process.env.PUBLIC_APP_URL || ""
  )
    .trim()
    .replace(/\/+$/, "");

  return baseUrl ? `${baseUrl}/zd-logo.jpeg` : "";
};

const SELLER = {
  name: "ZD MOBILE",
  tagline: "Mobile & Accessories",
  logoPath: "/zd-logo.jpeg", // public/zd-logo.jpeg
  logoUrl: resolveEmailLogoUrl(), // e.g. "https://your-domain.com/zd-logo.jpeg"
  addressLines: [
    "Amar General Store, GROUND FLOOR",
    "G-41, Raas Ul Assad Town, OPPO CHAMPA MASJID,",
    "Gomtipur, Ahmedabad, Gujarat - 380021",
  ],
  gstin: "24CEYPA7350H1ZA",
  state: "Gujarat",
  stateCode: "24",
  hsn: "85171300", // Mobile phones
};

const TERMS = [
  "All service and support to be provided by Authorized Apple store.",
  "All devices come with mentioned warranty, which covers hardware malfunction and issues.",
  'Battery health is covered under warranty only in case of "Mandatory Service Required" message.',
  "Older variants which got discontinued comes with minor modifications from company itself, so ZD MOBILE is not liable for those things.",
  "Android comes with no warranty. Android phones comes with some services provider's logo, as they have coloration with companies for free 1-year network.",
  "All our devices are global products. So android has no warranty & if eligible apple product has available mentioned warranty.",
  "All Devices Are Pre-Owned. All devices are activated. No warranty on physical & water damage.",
  "Once the Invoice is generated, the product is non-refundable & non-returnable. If under any condition Return eligible after purchase 15 to 20% amount will be deducted.",
  "Any dispute related to purchase or sale shall be subject to Ahmedabad Jurisdiction only.",
  "If Apple warranty is available on device then ZD MOBILE is not responsible for it.",
];

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

const escapeHtml = (val = "") =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const fmtAmount = (num = 0) =>
  Number(num || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatINR = (num = 0) => `₹${fmtAmount(num)}`;
const formatPdfMoney = (num = 0) => `Rs. ${fmtAmount(num)}`;

const formatInvoiceDate = (d) => {
  const date = d ? new Date(d) : new Date();
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "2-digit",
      timeZone: "Asia/Kolkata",
    })
    .replace(/ /g, "-"); // 15-Dec-26
};

// Indian number system -> words
const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

const twoDigitWords = (n) =>
  n < 20
    ? ONES[n]
    : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;

const intToWords = (n) => {
  if (n === 0) return "Zero";
  const parts = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const hundred = Math.floor(n / 100);
  const rest = n % 100;

  if (crore) parts.push(`${twoDigitWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitWords(rest));
  return parts.join(" ");
};

const amountInWords = (amount = 0) => {
  const total = Math.round(Number(amount || 0) * 100);
  const rupees = Math.floor(total / 100);
  const paise = total % 100;
  let out = `INR ${intToWords(rupees)}`;
  if (paise) out += ` and ${twoDigitWords(paise)} Paise`;
  return `${out} Only`;
};

// Build normalized rows (used by both PDF and HTML)
const buildItemRows = (items = []) =>
  items.map((item) => {
    const qty = Math.max(1, Number(item.qty || 1));
    const price = Number(item.price || 0);
    const lineTotal =
      item.lineTotal !== undefined ? Number(item.lineTotal) : price * qty;
    const spec = [item.brand, item.variant, item.color]
      .filter(Boolean)
      .join(" - ");
    const units = Array.isArray(item.units) ? item.units : [];

    const batchLines = units
      .map((u) => {
        const parts = [
          u?.imei1 ? `IMEI 1: ${u.imei1}` : "",
          u?.imei2 ? `IMEI 2: ${u.imei2}` : "",
          u?.serialNumber ? `Serial: ${u.serialNumber}` : "",
        ].filter(Boolean);
        return parts.length ? `Batch : ${parts.join(" / ")}` : "";
      })
      .filter(Boolean);

    return {
      title: String(item.title || "Item"),
      spec,
      batchLines,
      qty,
      price,
      lineTotal,
    };
  });

// ---------------------------------------------------------------
// PDF (raw, no dependency)
// ---------------------------------------------------------------

const toPdfSafeText = (val = "") =>
  String(val ?? "")
    .replace(/₹/g, "Rs. ")
    .replace(/[•|]/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .trim();

const textWidth = (s = "", size = 8.5, bold = false) =>
  String(s).length * size * (bold ? 0.54 : 0.49);

const wrapByWidth = (text = "", maxWidth = 200, size = 8.5, bold = false) => {
  const words = String(text ?? "").replace(/\s+/g, " ").trim().split(" ");
  const lines = [];
  let cur = "";

  const pushChunkedWord = (word) => {
    if (textWidth(word, size, bold) <= maxWidth) {
      cur = word;
      return;
    }
    let part = "";
    for (const ch of word) {
      const nextPart = part + ch;
      if (textWidth(nextPart, size, bold) <= maxWidth) {
        part = nextPart;
      } else {
        if (part) lines.push(part);
        part = ch;
      }
    }
    cur = part;
  };

  for (const w of words) {
    if (!w) continue;
    const next = cur ? `${cur} ${w}` : w;
    if (textWidth(next, size, bold) <= maxWidth) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      pushChunkedWord(w);
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
};

const buildInvoicePdfBase64 = (order, meta) => {
  const PAGE_W = 595;
  const PAGE_H = 842;
  const ops = [];

  const T = (x, y, s, o = {}) => {
    const { size = 8.5, bold = false, align = "left", color = "0 0 0" } = o;
    const safe = toPdfSafeText(s);
    if (!safe) return;
    const w = textWidth(safe, size, bold);
    let px = x;
    if (align === "right") px = x - w;
    if (align === "center") px = x - w / 2;
    ops.push(
      `BT ${color} rg ${bold ? "/F2" : "/F1"} ${size} Tf 1 0 0 1 ${px.toFixed(2)} ${(PAGE_H - y).toFixed(2)} Tm (${safe}) Tj ET`
    );
  };
  const L = (x1, y1, x2, y2) =>
    ops.push(`0 0 0 RG 0.6 w ${x1} ${PAGE_H - y1} m ${x2} ${PAGE_H - y2} l S`);
  const R = (x, y, w, h) =>
    ops.push(`0 0 0 RG 0.8 w ${x} ${PAGE_H - y - h} ${w} ${h} re S`);
  const F = (x, y, w, h, color = "0.1 0.1 0.1") =>
    ops.push(`${color} rg ${x} ${PAGE_H - y - h} ${w} ${h} re f`);

  const X0 = 30;
  const X1 = 565;
  const MID = 300;

  T(PAGE_W / 2, 34, "Tax Invoice", { size: 13, bold: true, align: "center" });
  T(PAGE_W / 2, 46, "Customer Copy", { size: 8, align: "center" });

  const TOP = 54;
  const SELLER_B = 134;
  const CONSIGNEE_B = 200;
  const BUYER_B = 266;

  F(X0 + 5, TOP + 6, 40, 40);
  T(X0 + 25, TOP + 31, "ZD", {
    size: 16,
    bold: true,
    align: "center",
    color: "1 1 1",
  });
  T(X0 + 25, TOP + 58, "Mobile &", { size: 6, align: "center" });
  T(X0 + 25, TOP + 65, "Accessories", { size: 6, align: "center" });

  let sy = TOP + 14;
  T(X0 + 55, sy, SELLER.name, { size: 10, bold: true });
  sy += 11;
  SELLER.addressLines.forEach((ln) => {
    T(X0 + 55, sy, ln, { size: 8 });
    sy += 10;
  });
  T(X0 + 55, sy, `GSTIN/UIN: ${SELLER.gstin}`, { size: 8 });
  sy += 10;
  T(X0 + 55, sy, `State Name : ${SELLER.state}, Code : ${SELLER.stateCode}`, {
    size: 8,
  });

  const partyBlock = (yTop, label) => {
    T(X0 + 4, yTop + 11, label, { size: 7.5 });
    T(X0 + 4, yTop + 22, String(order.customerName || "-").toUpperCase(), {
      size: 8.5,
      bold: true,
    });
    T(X0 + 4, yTop + 32, String(order.customerPhone || ""), { size: 8 });
    let ay = yTop + 42;
    if (order.address) {
      wrapByWidth(order.address, MID - X0 - 12, 7.5)
        .slice(0, 2)
        .forEach((ln) => {
          T(X0 + 4, ay, ln, { size: 7.5 });
          ay += 9;
        });
    }
    T(
      X0 + 4,
      Math.max(ay, yTop + 50),
      `State Name    : ${SELLER.state}, Code : ${SELLER.stateCode}`,
      { size: 8 }
    );
  };
  partyBlock(SELLER_B, "Consignee (Ship to)");
  partyBlock(CONSIGNEE_B, "Buyer (Bill to)");

  const rowH = (BUYER_B - TOP) / 6;
  const rightCells = [
    [
      ["Invoice No.", meta.orderNum],
      ["Dated", meta.invoiceDate],
    ],
    [
      ["Delivery Note", ""],
      ["Mode/Terms of Payment", order.paymentMethod || ""],
    ],
    [
      ["Buyer's Order No.", ""],
      ["Dated", ""],
    ],
    [
      ["Dispatch Doc No.", ""],
      ["Delivery Note Date", ""],
    ],
    [
      ["Dispatched through", ""],
      ["Destination", ""],
    ],
    [
      ["Terms of Delivery", ""],
      ["", ""],
    ],
  ];
  const MID2 = 430;
  rightCells.forEach((row, i) => {
    const ry = TOP + i * rowH;
    T(MID + 4, ry + 9, row[0][0], { size: 7.5 });
    if (row[0][1]) T(MID + 4, ry + 20, row[0][1], { size: 8.5, bold: true });
    T(MID2 + 4, ry + 9, row[1][0], { size: 7.5 });
    if (row[1][1]) T(MID2 + 4, ry + 20, row[1][1], { size: 8.5, bold: true });
    if (i > 0) L(MID, ry, X1, ry);
  });
  L(MID2, TOP, MID2, TOP + rowH * 5);

  L(X0, SELLER_B, MID, SELLER_B);
  L(X0, CONSIGNEE_B, MID, CONSIGNEE_B);
  L(X0, BUYER_B, X1, BUYER_B);
  L(MID, TOP, MID, BUYER_B);

  const C = {
    sl: X0,
    desc: 54,
    hsn: 266,
    qty: 314,
    rate: 362,
    per: 422,
    disc: 448,
    amt: 486,
    end: X1,
  };
  const HEAD_H = 18;
  const HEAD_Y = BUYER_B;
  T(C.sl + 4, HEAD_Y + 12, "SI No.", { size: 7.5 });
  T(C.desc + 6, HEAD_Y + 12, "Description of Goods", { size: 8, bold: true });
  T(C.hsn + 4, HEAD_Y + 12, "HSN/SAC", { size: 7.5 });
  T(C.qty + 4, HEAD_Y + 12, "Quantity", { size: 7.5 });
  T(C.rate + 4, HEAD_Y + 12, "Rate", { size: 7.5 });
  T(C.per + 4, HEAD_Y + 12, "per", { size: 7.5 });
  T(C.disc + 3, HEAD_Y + 12, "Disc. %", { size: 7 });
  T(C.end - 6, HEAD_Y + 12, "Amount", { size: 7.5, align: "right" });
  L(X0, HEAD_Y + HEAD_H, X1, HEAD_Y + HEAD_H);

  const rows = buildItemRows(meta.items);
  const descWidth = C.hsn - C.desc - 10;
  let ry = HEAD_Y + HEAD_H + 5;
  const bodyStart = ry - 5;

  const drawRow = (no, lines, qtyTxt, rateTxt, amtTxt, hsn) => {
    const startY = ry;
    if (no !== "") T(C.sl + 10, startY + 9, String(no), { size: 8.5 });
    let ly = startY + 9;
    lines.forEach((ln) => {
      T(C.desc + 5, ly, ln.text, {
        size: ln.size || 8.5,
        bold: !!ln.bold,
      });
      ly += ln.gap || 10.5;
    });
    if (hsn) T(C.hsn + 4, startY + 9, hsn, { size: 8 });
    if (qtyTxt) {
      T(C.rate - 5, startY + 9, qtyTxt, {
        size: 8.5,
        bold: true,
        align: "right",
      });
      T(C.rate - 5, startY + 20, qtyTxt, { size: 8, align: "right" });
    }
    if (rateTxt) {
      T(C.per - 5, startY + 9, rateTxt, { size: 8.5, align: "right" });
      T(C.per + 6, startY + 9, "PC", { size: 8.5 });
    }
    if (amtTxt) {
      T(C.end - 5, startY + 9, amtTxt, {
        size: 8.5,
        bold: true,
        align: "right",
      });
    }
    ry = Math.max(ly, startY + 26) + 5;
  };

  rows.forEach((r, idx) => {
    const lines = [];
    wrapByWidth(r.title, descWidth, 8.5, true).forEach((t) =>
      lines.push({ text: t, bold: true })
    );
    if (r.spec) {
      wrapByWidth(r.spec, descWidth, 7.5).forEach((t) =>
        lines.push({ text: t, size: 7.5 })
      );
    }
    r.batchLines.forEach((b) =>
      wrapByWidth(b, descWidth, 7.5).forEach((t) =>
        lines.push({ text: t, size: 7.5 })
      )
    );
    drawRow(
      idx + 1,
      lines,
      `${r.qty} PC`,
      fmtAmount(r.price),
      fmtAmount(r.lineTotal),
      SELLER.hsn
    );
  });

  if (meta.deliveryFee > 0) {
    drawRow(
      "",
      [{ text: "Delivery Fee", bold: true }],
      "",
      "",
      fmtAmount(meta.deliveryFee),
      ""
    );
  }
  if (meta.couponDiscount > 0) {
    drawRow(
      "",
      [{ text: `Less: Coupon (${order.couponCode || "Coupon"})`, bold: true }],
      "",
      "",
      `-${fmtAmount(meta.couponDiscount)}`,
      ""
    );
  }

  const bodyEnd = Math.max(ry, bodyStart + 84);
  const totalQty = rows.reduce((s, r) => s + r.qty, 0);

  L(X0, bodyEnd, X1, bodyEnd);
  T(C.qty - 6, bodyEnd + 13, "Total", { size: 8.5, align: "right" });
  T(C.rate - 5, bodyEnd + 13, `${totalQty} PC`, {
    size: 8.5,
    bold: true,
    align: "right",
  });
  T(C.end - 5, bodyEnd + 13, formatPdfMoney(meta.grandTotal), {
    size: 9.5,
    bold: true,
    align: "right",
  });
  const totalEnd = bodyEnd + 20;
  L(X0, totalEnd, X1, totalEnd);

  [C.desc, C.hsn, C.qty, C.rate, C.per, C.disc, C.amt].forEach((cx) =>
    L(cx, HEAD_Y, cx, totalEnd)
  );

  let wy = totalEnd + 11;
  T(X0 + 4, wy, "Amount Chargeable (in words)", { size: 7.5 });
  T(X1 - 4, wy, "E. & O.E", { size: 7.5, align: "right" });
  wy += 12;
  T(X0 + 4, wy, amountInWords(meta.grandTotal), { size: 9, bold: true });
  wy += 8;
  L(X0, wy, X1, wy);

  const TV = 475;
  T(TV + 45, wy + 11, "Taxable", { size: 7.5, align: "center" });
  T(TV + 45, wy + 20, "Value", { size: 7.5, align: "center" });
  T((X0 + TV) / 2, wy + 15, "HSN/SAC", { size: 8, align: "center" });
  const hsnRowY = wy + 26;
  L(X0, hsnRowY, X1, hsnRowY);
  T(X0 + 4, hsnRowY + 11, SELLER.hsn, { size: 8.5 });
  T(X1 - 5, hsnRowY + 11, fmtAmount(meta.grandTotal), {
    size: 8.5,
    align: "right",
  });
  const hsnTotY = hsnRowY + 16;
  L(X0, hsnTotY, X1, hsnTotY);
  T(TV - 8, hsnTotY + 11, "Total", { size: 8.5, align: "right" });
  T(X1 - 5, hsnTotY + 11, fmtAmount(meta.grandTotal), {
    size: 8.5,
    bold: true,
    align: "right",
  });
  const hsnEnd = hsnTotY + 16;
  L(TV, wy, TV, hsnEnd);
  L(X0, hsnEnd, X1, hsnEnd);

  T(X0 + 4, hsnEnd + 11, "Tax Amount (in words) :", { size: 8 });
  T(X0 + 108, hsnEnd + 11, "NIL", { size: 8.5, bold: true });
  let ty = hsnEnd + 24;
  T(X0 + 4, ty, "Declaration", { size: 8, bold: true });
  ty += 10;
  T(X0 + 4, ty, "Terms & Conditions", { size: 8, bold: true });
  ty += 10;

  const TERMS_W = 370;
  TERMS.forEach((t) => {
    wrapByWidth(t, TERMS_W, 7.0).forEach((ln, i) => {
      T(X0 + 4, ty, `${i === 0 ? "- " : "  "}${ln}`, { size: 7.0 });
      ty += 8.2;
    });
  });
  ty += 6;

  const SIG_X = 410;
  L(SIG_X, ty - 28, X1, ty - 28);
  T(X1 - 6, ty - 18, "for ZD MOBILE", {
    size: 8.5,
    bold: true,
    align: "right",
  });
  T(X1 - 6, ty + 4, "Authorised Signatory", { size: 8, align: "right" });
  const boxEnd = Math.max(ty + 10, hsnEnd + 135);

  R(X0, TOP, X1 - X0, boxEnd - TOP);

  T(PAGE_W / 2, boxEnd + 13, "This is a Computer Generated Invoice", {
    size: 8.5,
    align: "center",
  });

  const streamBody = `${ops.join("\n")}\n`;
  const streamLen = Buffer.byteLength(streamBody, "latin1");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamLen} >>\nstream\n${streamBody}endstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, "latin1").toString("base64");
};

// ---------------------------------------------------------------
// Email HTML (same Tax Invoice layout, inline CSS)
// ---------------------------------------------------------------

const buildInvoiceHtml = (order, meta) => {
  const rows = buildItemRows(meta.items);
  const b = "border:1px solid #000;";

  const sellerBrandHtml = SELLER.logoUrl
    ? `<img src="${escapeHtml(SELLER.logoUrl)}" alt="${escapeHtml(SELLER.name)}" style="max-height:46px;max-width:125px;object-fit:contain;display:block;margin-bottom:4px;" />`
    : `<div style="display:inline-block;background:#111827;color:#ffffff;font-weight:700;font-size:15px;padding:6px 10px;margin-bottom:4px;">ZD</div>`;

  const itemRowsHtml = rows
    .map(
      (r, idx) => `
      <tr>
        <td style="${b}padding:6px;text-align:center;vertical-align:top;">${idx + 1}</td>
        <td style="${b}padding:6px;vertical-align:top;">
          <div style="font-weight:700;">${escapeHtml(r.title)}</div>
          ${r.spec ? `<div style="font-size:11px;color:#374151;">${escapeHtml(r.spec)}</div>` : ""}
          ${r.batchLines.map((x) => `<div style="font-size:11px;color:#374151;">${escapeHtml(x)}</div>`).join("")}
        </td>
        <td style="${b}padding:6px;vertical-align:top;">${SELLER.hsn}</td>
        <td style="${b}padding:6px;text-align:right;vertical-align:top;"><strong>${r.qty} PC</strong></td>
        <td style="${b}padding:6px;text-align:right;vertical-align:top;">${fmtAmount(r.price)}</td>
        <td style="${b}padding:6px;text-align:center;vertical-align:top;">PC</td>
        <td style="${b}padding:6px;text-align:center;vertical-align:top;"></td>
        <td style="${b}padding:6px;text-align:right;vertical-align:top;"><strong>${fmtAmount(r.lineTotal)}</strong></td>
      </tr>`
    )
    .join("");

  const extraRow = (label, amt) => `
      <tr>
        <td style="${b}padding:6px;"></td>
        <td style="${b}padding:6px;font-weight:700;">${label}</td>
        <td style="${b}"></td><td style="${b}"></td><td style="${b}"></td><td style="${b}"></td><td style="${b}"></td>
        <td style="${b}padding:6px;text-align:right;font-weight:700;">${amt}</td>
      </tr>`;

  const extras =
    (meta.deliveryFee > 0
      ? extraRow("Delivery Fee", fmtAmount(meta.deliveryFee))
      : "") +
    (meta.couponDiscount > 0
      ? extraRow(
          `Less: Coupon (${escapeHtml(order.couponCode || "Coupon")})`,
          `-${fmtAmount(meta.couponDiscount)}`
        )
      : "");

  const totalQty = rows.reduce((s, r) => s + r.qty, 0);

  const party = (label) => `
    <div style="font-size:11px;">${label}</div>
    <div style="font-weight:700;">${escapeHtml(String(order.customerName || "-").toUpperCase())}</div>
    <div>${escapeHtml(order.customerPhone || "")}</div>
    ${order.address ? `<div style="font-size:11px;">${escapeHtml(order.address)}</div>` : ""}
    <div>State Name : ${SELLER.state}, Code : ${SELLER.stateCode}</div>`;

  const metaCell = (label, val) => `
    <td style="${b}padding:5px 8px;vertical-align:top;font-size:11px;min-height:34px;">
      ${label}<div style="font-size:13px;font-weight:700;">${escapeHtml(val || "")}</div>
    </td>`;

  return `
  <div style="font-family:Arial,sans-serif;max-width:760px;margin:0 auto;color:#000;font-size:12px;">
    <p style="margin:0 0 12px;font-size:14px;">Namaste <strong>${escapeHtml(order.customerName || "Customer")}</strong>, aapka order deliver ho chuka hai. Aapka Tax Invoice niche diya gaya hai (PDF copy bhi attach hai).</p>

    <div style="text-align:center;font-weight:700;font-size:16px;">Tax Invoice</div>
    <div style="text-align:center;font-size:11px;margin-bottom:4px;">Customer Copy</div>

    <table style="width:100%;border-collapse:collapse;${b}">
      <tr>
        <td rowspan="3" style="${b}padding:8px;vertical-align:top;width:50%;">
          ${sellerBrandHtml}
          <div style="font-weight:700;font-size:14px;">${escapeHtml(SELLER.name)}</div>
          ${SELLER.addressLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}
          <div>GSTIN/UIN: ${SELLER.gstin}</div>
          <div>State Name : ${SELLER.state}, Code : ${SELLER.stateCode}</div>
        </td>
        ${metaCell("Invoice No.", meta.orderNum)}
        ${metaCell("Dated", meta.invoiceDate)}
      </tr>
      <tr>
        ${metaCell("Mode/Terms of Payment", order.paymentMethod || "")}
        ${metaCell("Delivery Note", "")}
      </tr>
      <tr>
        ${metaCell("Buyer's Order No.", "")}
        ${metaCell("Destination", "")}
      </tr>
      <tr>
        <td colspan="3" style="${b}padding:8px;">${party("Consignee (Ship to)")}</td>
      </tr>
      <tr>
        <td colspan="3" style="${b}padding:8px;">${party("Buyer (Bill to)")}</td>
      </tr>
    </table>

    <div style="overflow-x:auto;">
    <table style="width:100%;border-collapse:collapse;margin-top:-1px;min-width:560px;">
      <thead>
        <tr style="background:#f3f4f6;">
          <th style="${b}padding:6px;">SI No.</th>
          <th style="${b}padding:6px;text-align:left;">Description of Goods</th>
          <th style="${b}padding:6px;">HSN/SAC</th>
          <th style="${b}padding:6px;">Quantity</th>
          <th style="${b}padding:6px;">Rate</th>
          <th style="${b}padding:6px;">per</th>
          <th style="${b}padding:6px;">Disc. %</th>
          <th style="${b}padding:6px;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml}
        ${extras}
        <tr>
          <td colspan="3" style="${b}padding:6px;text-align:right;">Total</td>
          <td style="${b}padding:6px;text-align:right;font-weight:700;">${totalQty} PC</td>
          <td colspan="3" style="${b}"></td>
          <td style="${b}padding:6px;text-align:right;font-weight:700;font-size:14px;">${formatINR(meta.grandTotal)}</td>
        </tr>
      </tbody>
    </table>
    </div>

    <table style="width:100%;border-collapse:collapse;margin-top:-1px;">
      <tr>
        <td style="${b}padding:6px 8px;">
          <div style="font-size:11px;">Amount Chargeable (in words)</div>
          <div style="font-weight:700;font-size:13px;">${escapeHtml(amountInWords(meta.grandTotal))}</div>
        </td>
        <td style="${b}padding:6px 8px;text-align:right;font-size:11px;vertical-align:top;">E. &amp; O.E</td>
      </tr>
    </table>

    <table style="width:100%;border-collapse:collapse;margin-top:-1px;">
      <tr>
        <th style="${b}padding:6px;text-align:left;">HSN/SAC</th>
        <th style="${b}padding:6px;text-align:right;">Taxable Value</th>
      </tr>
      <tr>
        <td style="${b}padding:6px;">${SELLER.hsn}</td>
        <td style="${b}padding:6px;text-align:right;">${fmtAmount(meta.grandTotal)}</td>
      </tr>
      <tr>
        <td style="${b}padding:6px;text-align:right;"><strong>Total</strong></td>
        <td style="${b}padding:6px;text-align:right;"><strong>${fmtAmount(meta.grandTotal)}</strong></td>
      </tr>
    </table>

    <div style="${b}border-top:none;padding:8px;">
      <div>Tax Amount (in words) : <strong>NIL</strong></div>
      <div style="margin-top:8px;font-weight:700;">Declaration</div>
      <div style="font-weight:700;">Terms &amp; Conditions</div>
      <ul style="margin:4px 0 0;padding-left:18px;font-size:11px;line-height:1.45;">
        ${TERMS.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}
      </ul>
      <div style="text-align:right;margin-top:14px;">
        <div style="font-weight:700;">for ZD MOBILE</div>
        <div style="margin-top:28px;font-size:11px;">Authorised Signatory</div>
      </div>
    </div>

    <p style="text-align:center;font-size:12px;margin:10px 0 0;">This is a Computer Generated Invoice</p>
  </div>`;
};

// ---------------------------------------------------------------
// Sender + main function
// ---------------------------------------------------------------

const parseSender = (rawFrom = "") => {
  const clean = String(rawFrom || "").trim();
  const match = clean.match(/^(?:"?([^"<]+)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || "ZD Mobile & Accessories").trim(),
      email: (match[2] || "zdmobile.info@gmail.com").trim(),
    };
  }
  return {
    name: "ZD Mobile & Accessories",
    email: clean || "zdmobile.info@gmail.com",
  };
};

export const sendInvoiceEmail = async (orderDoc) => {
  const order = orderDoc?.toObject ? orderDoc.toObject() : orderDoc || {};
  const toEmail = String(order.customerEmail || "").trim().toLowerCase();

  if (!toEmail) {
    return { sent: false, skipped: true, reason: "Customer email missing" };
  }

  const apiKey = String(process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("BREVO_API_KEY missing hai");
  }

  const sender = parseSender(process.env.MAIL_FROM);
  const items = Array.isArray(order.items) ? order.items : [];

  const orderNum = String(order.orderNumber || order._id || "").trim();
  const invoiceDate = formatInvoiceDate(order.deliveredAt);

  const couponDiscount = Number(order.couponDiscount || 0);
  const deliveryFee = Number(order.deliveryFee || 0);
  const grandTotal = Number(order.totalAmount || 0);

  const meta = {
    orderNum,
    invoiceDate,
    toEmail,
    items,
    couponDiscount,
    deliveryFee,
    grandTotal,
    senderEmail: sender.email,
  };

  const pdfBase64 = buildInvoicePdfBase64(order, meta);
  const htmlContent = buildInvoiceHtml(order, meta);
  const safeFileName = `Invoice-${orderNum.replace(/[^a-zA-Z0-9_-]/g, "") || "Order"}.pdf`;

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify({
      sender,
      to: [
        {
          email: toEmail,
          name: String(order.customerName || "Customer").trim(),
        },
      ],
      subject: `Tax Invoice for Order #${orderNum} — ZD Mobile & Accessories`,
      htmlContent,
      attachment: [{ name: safeFileName, content: pdfBase64 }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo API error (${res.status}): ${errText}`);
  }

  return { sent: true };
};