// ---------------------------------------------------------------
// ZD MOBILE - Tax Invoice (email HTML + PDF attachment)
// ---------------------------------------------------------------

const ZD_LOGO_JPEG_BASE64 =
  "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";

// Paste your existing `const ZD_LOGO_JPEG_BASE64 = "...";` line here if you embed it.

const resolveEmailLogoUrl = () => {
  const direct = String(process.env.INVOICE_LOGO_URL || "").trim();
  if (direct) return direct;

  const baseUrl = String(
    process.env.FRONTEND_URL || process.env.PUBLIC_APP_URL || ""
  )
    .trim()
    .replace(/\/+$/, "");

  return baseUrl
    ? `${baseUrl}/zd-logo.jpeg`
    : "https://zd-mobiles.vercel.app/zd-logo.jpeg";
};

const SELLER = {
  name: "ZD MOBILE",
  tagline: "Mobile & Accessories",
  logoPath: "/zd-logo.jpeg", // frontend/public/zd-logo.jpeg
  logoUrl: resolveEmailLogoUrl(),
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
  "All service and support must be provided by an Authorized Apple Store.",
  "All devices include the stated warranty covering hardware malfunctions and defects.",
  'Battery health is covered under warranty only if a "Mandatory Service Required" alert appears.',
  "Discontinued variants may have minor factory modifications; ZD MOBILE is not liable for them.",
  "Android devices carry no warranty. Some units may display a carrier logo due to network collaborations.",
  "All devices are global units. Android phones have no warranty; eligible Apple devices carry their stated warranty if applicable.",
  "All devices are pre-owned and activated. No warranty covers physical or water damage.",
  "Once the invoice is generated, items are non-refundable and non-returnable. If a return is permitted under any exception, 15% to 20% will be deducted.",
  "Any dispute related to purchase or sale is subject to Ahmedabad jurisdiction only.",
  "Where Apple warranty applies, ZD MOBILE is not responsible for warranty fulfillment.",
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

const formatPaymentMode = (order = {}) => {
  const rawMethod = String(order.paymentMethod || "").trim();
  const status = String(order.paymentStatus || "").trim().toLowerCase();
  const normalized = rawMethod.toLowerCase();

  if (!rawMethod) return "-";

  let label = rawMethod;
  if (normalized.includes("razorpay")) {
    label = "Razorpay (Online)";
  } else if (normalized.includes("upi")) {
    label = rawMethod;
  } else if (normalized === "cod" || normalized.includes("cash")) {
    label = "Cash on Delivery";
  } else if (normalized.includes("pickup") || normalized.includes("store")) {
    label = "Store Pickup";
  }

  if (status === "paid") return `${label} - Paid`;
  if (status === "failed") return `${label} - Failed`;
  if (status === "refunded") return `${label} - Refunded`;
  return label;
};

const formatOrderAddressLines = (order = {}) => {
  const lines = [];
  if (order.address) lines.push(String(order.address).trim());

  if (order.fulfillmentMode === "delivery") {
    const landmark = String(order.landmark || "").trim();
    const pincode = String(order.pincode || "").trim();
    const locParts = [
      landmark ? `Landmark: ${landmark}` : "",
      pincode ? `PIN: ${pincode}` : "",
    ].filter(Boolean);
    if (locParts.length) lines.push(locParts.join(" | "));
  } else {
    const branch = String(
      order.pickupBranchLabel || order.pickupBranch || ""
    ).trim();
    const slot = String(order.pickupSlot || "").trim();
    const pickupParts = [
      branch ? `Store: ${branch}` : "",
      slot ? `Slot: ${slot}` : "",
    ].filter(Boolean);
    if (pickupParts.length) lines.push(pickupParts.join(" | "));
  }

  return lines;
};

const isOnlineRefundEligible = (order = {}) => {
  const method = String(order.paymentMethod || "").trim().toLowerCase();
  const status = String(order.paymentStatus || "").trim().toLowerCase();
  const fulfillment = String(order.fulfillmentMode || "").trim().toLowerCase();
  const hasRazorpayIds = Boolean(
    String(order.razorpayPaymentId || "").trim() ||
      String(order.razorpayOrderId || "").trim()
  );

  const isCodOrPickup =
    fulfillment === "pickup" ||
    method.includes("cod") ||
    method.includes("cash on delivery") ||
    method.includes("pay on delivery") ||
    method.includes("pay at store") ||
    method.includes("store pickup");

  if (isCodOrPickup && !hasRazorpayIds) return false;

  const isOnlineMethod =
    method.includes("razorpay") ||
    method.includes("upi") ||
    method.includes("card") ||
    method.includes("netbanking") ||
    method.includes("online");

  return (
    hasRazorpayIds ||
    (isOnlineMethod && ["paid", "refunded", "pending"].includes(status)) ||
    status === "paid" ||
    status === "refunded"
  );
};

const formatInvoiceDate = (d) => {
  const date = d ? new Date(d) : new Date();
  return date
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "2-digit",
      timeZone: "Asia/Kolkata",
    })
    .replace(/ /g, "-");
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
// PDF (raw, no dependency + optional JPEG XObject)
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

const parseJpegDimensions = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;

  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break;

    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2 || offset + 2 + segLen > buf.length) break;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xcf);

    if (isSof && offset + 9 <= buf.length) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      if (width > 0 && height > 0) return { width, height };
    }
    offset += 2 + segLen;
  }
  return null;
};

const decodeJpegBase64 = (raw = "") => {
  const clean = String(raw || "")
    .replace(/^data:image\/jpe?g;base64,/i, "")
    .replace(/\s+/g, "");
  if (!clean) return null;
  try {
    const buf = Buffer.from(clean, "base64");
    return parseJpegDimensions(buf) ? buf : null;
  } catch {
    return null;
  }
};

const getLogoJpegBuffer = () => {
  const topLevelBase64 =
    typeof ZD_LOGO_JPEG_BASE64 === "string" ? ZD_LOGO_JPEG_BASE64 : "";
  const candidates = [
    topLevelBase64,
    globalThis.ZD_LOGO_JPEG_BASE64,
    process.env.ZD_LOGO_JPEG_BASE64,
  ];

  for (const raw of candidates) {
    const buf = decodeJpegBase64(raw);
    if (buf) return buf;
  }
  return null;
};

const buildInvoicePdfBase64 = (order, meta) => {
  const PAGE_W = 595;
  const PAGE_H = 842;
  const ops = [];
  const logoBuf = getLogoJpegBuffer();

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

  if (logoBuf) {
    const imgX = X0 + 5;
    const imgY = TOP + 7;
    const imgW = 45;
    const imgH = 28;
    const pdfImgBottomY = PAGE_H - (imgY + imgH);
    ops.push(
      `q ${imgW} 0 0 ${imgH} ${imgX} ${pdfImgBottomY.toFixed(2)} cm /Im1 Do Q`
    );
  } else {
    F(X0 + 5, TOP + 6, 40, 40);
    T(X0 + 25, TOP + 31, "ZD", {
      size: 16,
      bold: true,
      align: "center",
      color: "1 1 1",
    });
    T(X0 + 25, TOP + 58, "Mobile &", { size: 6, align: "center" });
    T(X0 + 25, TOP + 65, "Accessories", { size: 6, align: "center" });
  }

  const textStartX = X0 + 60;
  let sy = TOP + 14;
  T(textStartX, sy, SELLER.name, { size: 10, bold: true });
  sy += 11;
  SELLER.addressLines.forEach((ln) => {
    T(textStartX, sy, ln, { size: 8 });
    sy += 10;
  });
  T(textStartX, sy, `GSTIN/UIN: ${SELLER.gstin}`, { size: 8 });
  sy += 10;
  T(textStartX, sy, `State Name : ${SELLER.state}, Code : ${SELLER.stateCode}`, {
    size: 8,
  });

  const addrLines = formatOrderAddressLines(order);

  const partyBlock = (yTop, label) => {
    T(X0 + 4, yTop + 11, label, { size: 7.5 });
    T(X0 + 4, yTop + 22, String(order.customerName || "-").toUpperCase(), {
      size: 8.5,
      bold: true,
    });
    T(X0 + 4, yTop + 32, String(order.customerPhone || ""), { size: 8 });
    let ay = yTop + 42;
    if (addrLines.length) {
      wrapByWidth(addrLines.join(" - "), MID - X0 - 12, 7.5)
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

  const paymentLabel = formatPaymentMode(order);
  const rowH = (BUYER_B - TOP) / 6;
  const rightCells = [
    [
      ["Invoice No.", meta.orderNum],
      ["Dated", meta.invoiceDate],
    ],
    [
      ["Delivery Note", ""],
      ["Mode/Terms of Payment", paymentLabel === "-" ? "" : paymentLabel],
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
  if (meta.prepaidDiscount > 0) {
    drawRow(
      "",
      [{ text: "Less: Prepaid Discount", bold: true }],
      "",
      "",
      `-${fmtAmount(meta.prepaidDiscount)}`,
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
  const dims = logoBuf ? parseJpegDimensions(logoBuf) : null;

  const pageResources = dims
    ? `<< /Font << /F1 4 0 R /F2 5 0 R >> /XObject << /Im1 7 0 R >> >>`
    : `<< /Font << /F1 4 0 R /F2 5 0 R >> >>`;

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources ${pageResources} /Contents 6 0 R >>\nendobj\n`,
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamLen} >>\nstream\n${streamBody}endstream\nendobj\n`,
  ];

  if (dims && logoBuf) {
    const header = Buffer.from(
      `7 0 obj\n<< /Type /XObject /Subtype /Image /Width ${dims.width} /Height ${dims.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logoBuf.length} >>\nstream\n`,
      "latin1"
    );
    const footer = Buffer.from("\nendstream\nendobj\n", "latin1");

    const chunks = [Buffer.from("%PDF-1.4\n", "latin1")];
    const offsets = [0];

    const appendPart = (buf) => {
      const curLen = chunks.reduce((acc, c) => acc + c.length, 0);
      offsets.push(curLen);
      chunks.push(buf);
    };

    objects.forEach((o) => appendPart(Buffer.from(o, "latin1")));
    appendPart(Buffer.concat([header, logoBuf, footer]));

    const xrefOffset = chunks.reduce((acc, c) => acc + c.length, 0);
    const totalObjs = objects.length + 1;
    let xref = `xref\n0 ${totalObjs + 1}\n`;
    xref += "0000000000 65535 f \n";
    for (let i = 1; i <= totalObjs; i += 1) {
      xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    chunks.push(Buffer.from(xref, "latin1"));

    return Buffer.concat(chunks).toString("base64");
  }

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
  const paymentLabel = formatPaymentMode(order);

  const sellerLogoHtml = SELLER.logoUrl
    ? `<img src="${escapeHtml(SELLER.logoUrl)}" alt="${escapeHtml(SELLER.name)}" width="85" height="51" style="display:block;width:85px;height:51px;object-fit:contain;border:0;margin-bottom:6px;" />`
    : "";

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
      : "") +
    (meta.prepaidDiscount > 0
      ? extraRow("Less: Prepaid Discount", `-${fmtAmount(meta.prepaidDiscount)}`)
      : "");

  const totalQty = rows.reduce((s, r) => s + r.qty, 0);
  const addrLines = formatOrderAddressLines(order);

  const party = (label) => `
    <div style="font-size:11px;">${label}</div>
    <div style="font-weight:700;">${escapeHtml(String(order.customerName || "-").toUpperCase())}</div>
    <div>${escapeHtml(order.customerPhone || "")}</div>
    ${addrLines.map((l) => `<div style="font-size:11px;">${escapeHtml(l)}</div>`).join("")}
    <div>State Name : ${SELLER.state}, Code : ${SELLER.stateCode}</div>`;

  const metaCell = (label, val) => `
    <td style="${b}padding:5px 8px;vertical-align:top;font-size:11px;min-height:34px;">
      ${label}<div style="font-size:13px;font-weight:700;">${escapeHtml(val || "")}</div>
    </td>`;

  return `
  <div style="font-family:Arial,sans-serif;max-width:760px;margin:0 auto;color:#000;font-size:12px;">
    <p style="margin:0 0 12px;font-size:14px;">Hello <strong>${escapeHtml(order.customerName || "Customer")}</strong>, your order has been delivered. Your Tax Invoice is below (a PDF copy is attached).</p>

    <div style="text-align:center;font-weight:700;font-size:16px;">Tax Invoice</div>
    <div style="text-align:center;font-size:11px;margin-bottom:4px;">Customer Copy</div>

    <table style="width:100%;border-collapse:collapse;${b}">
      <tr>
        <td rowspan="3" style="${b}padding:8px;vertical-align:top;width:50%;">
          ${sellerLogoHtml}
          <div style="font-weight:700;font-size:14px;">${escapeHtml(SELLER.name)}</div>
          ${SELLER.addressLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}
          <div>GSTIN/UIN: ${SELLER.gstin}</div>
          <div>State Name : ${SELLER.state}, Code : ${SELLER.stateCode}</div>
        </td>
        ${metaCell("Invoice No.", meta.orderNum)}
        ${metaCell("Dated", meta.invoiceDate)}
      </tr>
      <tr>
        ${metaCell("Mode/Terms of Payment", paymentLabel === "-" ? "" : paymentLabel)}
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
// Sender + main functions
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

// 1) Order Delivered Invoice Mail
export const sendInvoiceEmail = async (orderDoc) => {
  const order = orderDoc?.toObject ? orderDoc.toObject() : orderDoc || {};
  const toEmail = String(order.customerEmail || "").trim().toLowerCase();

  if (!toEmail) {
    return { sent: false, skipped: true, reason: "Customer email missing" };
  }

  const apiKey = String(process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("BREVO_API_KEY is missing");
  }

  const sender = parseSender(process.env.MAIL_FROM);
  const items = Array.isArray(order.items) ? order.items : [];

  const orderNum = String(order.orderNumber || order._id || "").trim();
  const invoiceDate = formatInvoiceDate(order.deliveredAt);

  const couponDiscount = Number(order.couponDiscount || 0);
  const prepaidDiscount = Number(order.prepaidDiscount || 0);
  const deliveryFee = Number(order.deliveryFee || 0);
  const grandTotal = Number(order.totalAmount || 0);

  const meta = {
    orderNum,
    invoiceDate,
    toEmail,
    items,
    couponDiscount,
    prepaidDiscount,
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

// 2) Order Placed Confirmation Mail
export const sendOrderPlacedEmail = async (orderDoc) => {
  const order = orderDoc?.toObject ? orderDoc.toObject() : orderDoc || {};
  const toEmail = String(order.customerEmail || "").trim().toLowerCase();

  if (!toEmail) {
    return { sent: false, skipped: true, reason: "Customer email missing" };
  }

  const apiKey = String(process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("BREVO_API_KEY is missing");
  }

  const sender = parseSender(process.env.MAIL_FROM);
  const items = Array.isArray(order.items) ? order.items : [];
  const orderNum = String(order.orderNumber || order._id || "").trim();
  const grandTotal = Number(order.totalAmount || 0);
  const couponDiscount = Number(order.couponDiscount || 0);
  const prepaidDiscount = Number(order.prepaidDiscount || 0);
  const deliveryFee = Number(order.deliveryFee || 0);
  const paymentMode = formatPaymentMode(order);
  const addrLines = formatOrderAddressLines(order);

  const itemsListHtml = items
    .map((it) => {
      const qty = Math.max(1, Number(it?.qty || 1));
      const price = Number(it?.price || 0);
      const lineTotal =
        it?.lineTotal !== undefined ? Number(it.lineTotal) : price * qty;
      const spec = [it?.brand, it?.variant, it?.color]
        .filter(Boolean)
        .join(" - ");

      return `
        <tr>
          <td style="border:1px solid #d1d5db;padding:8px;">
            <div style="font-weight:700;">${escapeHtml(it?.title || "Item")}</div>
            ${spec ? `<div style="font-size:12px;color:#4b5563;">${escapeHtml(spec)}</div>` : ""}
          </td>
          <td style="border:1px solid #d1d5db;padding:8px;text-align:center;">${qty} PC</td>
          <td style="border:1px solid #d1d5db;padding:8px;text-align:right;font-weight:700;">${formatINR(lineTotal)}</td>
        </tr>`;
    })
    .join("");

  const summaryExtrasHtml =
    (deliveryFee > 0
      ? `<tr>
          <td colspan="2" style="border:1px solid #d1d5db;padding:8px;text-align:right;">Delivery Fee</td>
          <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">${formatINR(deliveryFee)}</td>
        </tr>`
      : "") +
    (couponDiscount > 0
      ? `<tr>
          <td colspan="2" style="border:1px solid #d1d5db;padding:8px;text-align:right;">Less: Coupon (${escapeHtml(order.couponCode || "Coupon")})</td>
          <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">-${formatINR(couponDiscount)}</td>
        </tr>`
      : "") +
    (prepaidDiscount > 0
      ? `<tr>
          <td colspan="2" style="border:1px solid #d1d5db;padding:8px;text-align:right;">Less: Prepaid Discount</td>
          <td style="border:1px solid #d1d5db;padding:8px;text-align:right;">-${formatINR(prepaidDiscount)}</td>
        </tr>`
      : "");

  const htmlContent = `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#111827;font-size:13px;">
      <h2 style="margin:0 0 8px;color:#111827;">Order Placed Successfully</h2>
      <p style="margin:0 0 14px;">Hello <strong>${escapeHtml(order.customerName || "Customer")}</strong>, your order <strong>#${escapeHtml(orderNum)}</strong> has been placed successfully.</p>

      <div style="background:#f9fafb;border:1px solid #e5e7eb;padding:10px 12px;margin-bottom:14px;">
        <div><strong>Order ID:</strong> ${escapeHtml(orderNum)}</div>
        <div><strong>Payment Mode:</strong> ${escapeHtml(paymentMode)}</div>
        <div><strong>Address / Store:</strong> ${escapeHtml(addrLines.join(" | ") || "-")}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="border:1px solid #d1d5db;padding:8px;text-align:left;">Item</th>
            <th style="border:1px solid #d1d5db;padding:8px;text-align:center;">Qty</th>
            <th style="border:1px solid #d1d5db;padding:8px;text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${itemsListHtml}
          ${summaryExtrasHtml}
          <tr>
            <td colspan="2" style="border:1px solid #d1d5db;padding:8px;text-align:right;font-weight:700;">Total Amount</td>
            <td style="border:1px solid #d1d5db;padding:8px;text-align:right;font-weight:700;">${formatINR(grandTotal)}</td>
          </tr>
        </tbody>
      </table>

      <p style="margin:0;color:#4b5563;font-size:12px;">Once your order is delivered, we will send your Tax Invoice by email. Thank you — <strong>${escapeHtml(SELLER.name)}</strong>.</p>
    </div>`;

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
      subject: `Order Placed Successfully — Order #${orderNum} | ${SELLER.name}`,
      htmlContent,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo API error (${res.status}): ${errText}`);
  }

  return { sent: true };
};

// 3) Order Cancelled Mail (online-only 5-7 working days refund note)
export const sendOrderCancelledEmail = async (orderDoc) => {
  const order = orderDoc?.toObject ? orderDoc.toObject() : orderDoc || {};
  const toEmail = String(order.customerEmail || "").trim().toLowerCase();

  if (!toEmail) {
    return { sent: false, skipped: true, reason: "Customer email missing" };
  }

  const apiKey = String(process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("BREVO_API_KEY is missing");
  }

  const sender = parseSender(process.env.MAIL_FROM);
  const orderNum = String(order.orderNumber || order._id || "").trim();
  const grandTotal = Number(order.totalAmount || 0);
  const paymentMode = formatPaymentMode(order);
  const reasonText = String(
    order.cancelReason || order.cancellationReason || "Cancelled as requested"
  ).trim();
  const showRefundNotice = isOnlineRefundEligible(order);
  const isRefunded =
    String(order.paymentStatus || "").trim().toLowerCase() === "refunded";

  const refundBlockHtml = showRefundNotice
    ? `
      <div style="background:#fffbeb;border:1px solid #fcd34d;padding:10px 12px;margin-bottom:14px;color:#78350f;">
        <div style="font-weight:700;font-size:12px;text-transform:uppercase;margin-bottom:4px;">Online Refund Timeline</div>
        <div style="font-size:12px;line-height:1.45;">
          ${
            isRefunded
              ? "Your refund has been initiated via Razorpay and typically takes 5–7 working days to credit to your original payment source."
              : "For cancelled online payments, refunds (once initiated via Razorpay) typically take 5–7 working days to credit to your original payment source."
          }
        </div>
      </div>`
    : "";

  const htmlContent = `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#111827;font-size:13px;">
      <h2 style="margin:0 0 8px;color:#b91c1c;">Order Cancelled</h2>
      <p style="margin:0 0 14px;">Hello <strong>${escapeHtml(order.customerName || "Customer")}</strong>, your order <strong>#${escapeHtml(orderNum)}</strong> has been cancelled.</p>

      <div style="background:#f9fafb;border:1px solid #e5e7eb;padding:10px 12px;margin-bottom:14px;">
        <div><strong>Order ID:</strong> ${escapeHtml(orderNum)}</div>
        <div><strong>Payment Mode:</strong> ${escapeHtml(paymentMode)}</div>
        <div><strong>Order Amount:</strong> ${formatINR(grandTotal)}</div>
        <div><strong>Cancellation Reason:</strong> ${escapeHtml(reasonText)}</div>
      </div>

      ${refundBlockHtml}

      <p style="margin:0;color:#4b5563;font-size:12px;">If you have any questions, reply to this email or contact <strong>${escapeHtml(SELLER.name)}</strong>.</p>
    </div>`;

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
      subject: `Order Cancelled — Order #${orderNum} | ${SELLER.name}`,
      htmlContent,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo API error (${res.status}): ${errText}`);
  }

  return { sent: true };
};