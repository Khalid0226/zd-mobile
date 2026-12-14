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

  const orderNum = escapeHtml(order.orderNumber || order._id || "");
  const deliveredDate = order.deliveredAt
    ? new Date(order.deliveredAt).toLocaleString("en-IN")
    : new Date().toLocaleString("en-IN");

  const htmlContent = `
    <div style="font-family:Arial,sans-serif;max-width:680px;margin:0 auto;color:#111827;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
      <div style="background:#111827;color:#ffffff;padding:18px 22px;">
        <h2 style="margin:0;font-size:20px;">ZD Mobile & Accessories — Invoice</h2>
        <p style="margin:4px 0 0;font-size:13px;color:#d1d5db;">Order #${orderNum} • Delivered on ${escapeHtml(deliveredDate)}</p>
      </div>
      <div style="padding:20px 22px;">
        <p style="margin:0 0 14px;font-size:14px;">Namaste <strong>${escapeHtml(order.customerName || "Customer")}</strong>, aapka order deliver ho chuka hai. Niche aapke order ka invoice aur device details di gayi hain:</p>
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
          ${Number(order.couponDiscount || 0) > 0 ? `<div style="color:#059669;">Coupon (${escapeHtml(order.couponCode)}): -${formatINR(order.couponDiscount)}</div>` : ""}
          ${Number(order.deliveryFee || 0) > 0 ? `<div>Delivery Fee: ${formatINR(order.deliveryFee)}</div>` : ""}
          <div style="font-size:17px;font-weight:700;margin-top:6px;">Grand Total: ${formatINR(order.totalAmount)}</div>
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
      subject: `Invoice for Order #${order.orderNumber || order._id} — ZD Mobile & Accessories`,
      htmlContent,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo API error (${res.status}): ${errText}`);
  }

  return { sent: true };
};