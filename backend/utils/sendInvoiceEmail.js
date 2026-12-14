const escapeHtml = (val = "") =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatINR = (num = 0) =>
  `₹${Number(num || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const formatPdfMoney = (num = 0) =>
  `Rs. ${Number(num || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const toPdfSafeText = (val = "") =>
  String(val ?? "")
    .replace(/₹/g, "Rs. ")
    .replace(/[•|]/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .trim();

const wrapPdfLine = (text = "", maxChars = 88) => {
  const clean = toPdfSafeText(text);
  if (!clean) return [""];
  const words = clean.split(/\s+/);
  const lines = [];
  let current = "";

  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    } else if (`${current} ${word}`.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
};

const buildInvoicePdfBase64 = (order, meta) => {
  const ops = [];
  let y = 795;
  const leftX = 42;
  const rightX = 553;

  const addLine = (text, opts = {}) => {
    const {
      size = 10,
      bold = false,
      x = leftX,
      gap = 14,
      color = "0 0 0",
    } = opts;
    if (y < 55) return;
    const font = bold ? "/F2" : "/F1";
    const safe = toPdfSafeText(text);
    ops.push(
      `BT ${color} rg ${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${safe}) Tj ET`
    );
    y -= gap;
  };

  const addWrapped = (text, opts = {}) => {
    const {
      size = 10,
      bold = false,
      x = leftX,
      maxChars = 88,
      gap = 13,
      color = "0.15 0.15 0.15",
    } = opts;
    const lines = wrapPdfLine(text, maxChars);
    for (const ln of lines) {
      addLine(ln, { size, bold, x, gap, color });
    }
  };

  const addRule = (gapAfter = 10) => {
    if (y < 55) return;
    ops.push(
      `0.8 0.82 0.85 RG 0.8 w ${leftX} ${y} m ${rightX} ${y} l S`
    );
    y -= gapAfter;
  };

  addLine("ZD MOBILE & ACCESSORIES", {
    size: 16,
    bold: true,
    gap: 16,
    color: "0.06 0.09 0.16",
  });
  addLine("Gomtipur, Ahmedabad, Gujarat | INVOICE", {
    size: 9.5,
    bold: false,
    gap: 14,
    color: "0.39 0.45 0.55",
  });
  addLine(
    `Order #: ${meta.orderNum}   |   Status: DELIVERED   |   Date: ${meta.deliveredDate}`,
    {
      size: 9.5,
      bold: true,
      gap: 12,
      color: "0.06 0.09 0.16",
    }
  );
  addRule(12);

  addLine("CUSTOMER & DELIVERY DETAILS", {
    size: 10,
    bold: true,
    gap: 13,
    color: "0.85 0.35 0.04",
  });
  addWrapped(
    `Customer: ${order.customerName || "-"}   |   Phone: ${order.customerPhone || "-"}   |   Email: ${meta.toEmail}`,
    { size: 9.5, gap: 13 }
  );
  addWrapped(`Address / Store: ${order.address || "-"}`, {
    size: 9.5,
    gap: 13,
  });
  addWrapped(`Payment Method: ${order.paymentMethod || "-"}`, {
    size: 9.5,
    gap: 14,
  });
  addRule(12);

  addLine("ITEMS & DEVICE IMEI / SERIAL DETAILS", {
    size: 10,
    bold: true,
    gap: 14,
    color: "0.85 0.35 0.04",
  });

  meta.items.forEach((item, idx) => {
    const qty = Math.max(1, Number(item.qty || 1));
    const price = Number(item.price || 0);
    const lineTotal =
      item.lineTotal !== undefined ? Number(item.lineTotal) : price * qty;
    const spec = [item.brand, item.variant, item.color]
      .filter(Boolean)
      .join(" - ");

    addWrapped(
      `${idx + 1}. ${item.title || "Item"}${spec ? ` (${spec})` : ""}  |  Qty: ${qty}  |  Rate: ${formatPdfMoney(price)}  |  Total: ${formatPdfMoney(lineTotal)}`,
      { size: 9.5, bold: true, gap: 13, color: "0.06 0.09 0.16" }
    );

    const units = Array.isArray(item.units) ? item.units : [];
    units.forEach((u, uIdx) => {
      const uNum = u?.unitNumber || uIdx + 1;
      const parts = [
        u?.imei1 ? `IMEI 1: ${u.imei1}` : "",
        u?.imei2 ? `IMEI 2: ${u.imei2}` : "",
        u?.serialNumber ? `Serial: ${u.serialNumber}` : "",
      ].filter(Boolean);

      if (parts.length > 0) {
        addWrapped(`   Unit #${uNum}: ${parts.join("  /  ")}`, {
          size: 9,
          bold: false,
          gap: 12,
          color: "0.22 0.25 0.32",
        });
      }
    });

    y -= 4;
  });

  addRule(12);

  addLine("BILLING SUMMARY", {
    size: 10,
    bold: true,
    gap: 13,
    color: "0.85 0.35 0.04",
  });
  if (meta.couponDiscount > 0) {
    addLine(
      `Coupon (${order.couponCode || "Coupon"}): -${formatPdfMoney(meta.couponDiscount)}`,
      { size: 9.5, gap: 13, color: "0.08 0.5 0.24" }
    );
  }
  if (meta.deliveryFee > 0) {
    addLine(`Delivery Fee: ${formatPdfMoney(meta.deliveryFee)}`, {
      size: 9.5,
      gap: 13,
    });
  }
  addLine(`GRAND TOTAL: ${formatPdfMoney(meta.grandTotal)}`, {
    size: 12,
    bold: true,
    gap: 18,
    color: "0.85 0.35 0.04",
  });
  addWrapped(
    `Thank you for shopping with ZD Mobile & Accessories. Keep Order ID & IMEI/Serial safe for warranty. Support: ${meta.senderEmail}`,
    { size: 8.5, gap: 12, color: "0.42 0.47 0.54" }
  );

  const streamBody = `${ops.join("\n")}\n`;
  const streamLen = Buffer.byteLength(streamBody, "latin1");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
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
    return {
      sent: false,
      skipped: true,
      reason: "Customer email missing",
    };
  }

  const apiKey = String(process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("BREVO_API_KEY missing hai");
  }

  const sender = parseSender(process.env.MAIL_FROM);
  const items = Array.isArray(order.items) ? order.items : [];

  const itemsHtml = items
    .map((item, idx) => {
      const qty = Math.max(1, Number(item.qty || 1));
      const price = Number(item.price || 0);
      const lineTotal =
        item.lineTotal !== undefined ? Number(item.lineTotal) : price * qty;
      const units = Array.isArray(item.units) ? item.units : [];

      const unitsLines = units
        .map((u, uIdx) => {
          const uNum = u?.unitNumber || uIdx + 1;
          const parts = [
            u?.imei1 ? `IMEI 1: ${escapeHtml(u.imei1)}` : "",
            u?.imei2 ? `IMEI 2: ${escapeHtml(u.imei2)}` : "",
            u?.serialNumber ? `Serial: ${escapeHtml(u.serialNumber)}` : "",
          ].filter(Boolean);

          if (parts.length === 0) return "";
          return `<div style="font-size:12px;color:#374151;margin-top:3px;"><strong>Unit #${uNum}:</strong> ${parts.join(" • ")}</div>`;
        })
        .filter(Boolean)
        .join("");

      const specText = [item.brand, item.variant, item.color]
        .filter(Boolean)
        .join(" • ");

      return `
        <tr>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;vertical-align:top;">
            <div style="font-weight:600;color:#111827;">${idx + 1}. ${escapeHtml(item.title || "Item")}</div>
            ${specText ? `<div style="font-size:12px;color:#6b7280;">${escapeHtml(specText)}</div>` : ""}
            ${unitsLines}
          </td>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:center;vertical-align:top;">${qty}</td>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:right;vertical-align:top;">${formatINR(price)}</td>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;vertical-align:top;">${formatINR(lineTotal)}</td>
        </tr>
      `;
    })
    .join("");

  const orderNum = String(order.orderNumber || order._id || "").trim();
  const safeOrderNumHtml = escapeHtml(orderNum);
  const deliveredDate = order.deliveredAt
    ? new Date(order.deliveredAt).toLocaleString("en-IN")
    : new Date().toLocaleString("en-IN");

  const couponDiscount = Number(order.couponDiscount || 0);
  const deliveryFee = Number(order.deliveryFee || 0);
  const grandTotal = Number(order.totalAmount || 0);

  const pdfBase64 = buildInvoicePdfBase64(order, {
    orderNum,
    deliveredDate,
    toEmail,
    items,
    couponDiscount,
    deliveryFee,
    grandTotal,
    senderEmail: sender.email,
  });

  const safeFileName = `Invoice-${orderNum.replace(/[^a-zA-Z0-9_-]/g, "") || "Order"}.pdf`;

  const htmlContent = `
    <div style="font-family:Arial,sans-serif;max-width:680px;margin:0 auto;color:#111827;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
      <div style="background:#111827;color:#ffffff;padding:18px 22px;">
        <h2 style="margin:0;font-size:20px;">ZD Mobile & Accessories — Invoice</h2>
        <p style="margin:4px 0 0;font-size:13px;color:#d1d5db;">Order #${safeOrderNumHtml} • Delivered on ${escapeHtml(deliveredDate)}</p>
      </div>
      <div style="padding:20px 22px;">
        <p style="margin:0 0 14px;font-size:14px;">Namaste <strong>${escapeHtml(order.customerName || "Customer")}</strong>, aapka order deliver ho chuka hai. Niche aapke order ka invoice aur device details di gayi hain (PDF invoice bhi attach kiya gaya hai):</p>
        <div style="font-size:13px;color:#374151;background:#f9fafb;padding:12px;border-radius:6px;margin-bottom:16px;">
          <div><strong>Phone:</strong> ${escapeHtml(order.customerPhone || "-")}</div>
          <div><strong>Address / Store:</strong> ${escapeHtml(order.address || "-")}</div>
          <div><strong>Payment Method:</strong> ${escapeHtml(order.paymentMethod || "-")}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <thead>
            <tr style="background:#f3f4f6;text-align:left;">
              <th style="padding:10px;border-bottom:1px solid #d1d5db;">Item & Device Info</th>
              <th style="padding:10px;border-bottom:1px solid #d1d5db;text-align:center;">Qty</th>
              <th style="padding:10px;border-bottom:1px solid #d1d5db;text-align:right;">Rate</th>
              <th style="padding:10px;border-bottom:1px solid #d1d5db;text-align:right;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>
        <div style="margin-top:16px;text-align:right;font-size:14px;">
          ${couponDiscount > 0 ? `<div style="color:#059669;">Coupon (${escapeHtml(order.couponCode)}): -${formatINR(couponDiscount)}</div>` : ""}
          ${deliveryFee > 0 ? `<div>Delivery Fee: ${formatINR(deliveryFee)}</div>` : ""}
          <div style="font-size:17px;font-weight:700;margin-top:6px;">Grand Total: ${formatINR(grandTotal)}</div>
        </div>
      </div>
    </div>
  `;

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
      subject: `Invoice for Order #${safeOrderNumHtml} — ZD Mobile & Accessories`,
      htmlContent,
      attachment: [
        {
          name: safeFileName,
          content: pdfBase64,
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo API error (${res.status}): ${errText}`);
  }

  return { sent: true };
};