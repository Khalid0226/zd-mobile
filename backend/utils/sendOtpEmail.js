const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

export const sendOtpEmail = async ({ toEmail, toName = "Customer", otp }) => {
  const apiKey = String(process.env.BREVO_API_KEY || "").trim();
  const senderEmail = String(
    process.env.BREVO_SENDER_EMAIL || process.env.SENDER_EMAIL || ""
  ).trim();
  const senderName = String(
    process.env.BREVO_SENDER_NAME || "ZD Mobile"
  ).trim();

  if (!apiKey) {
    throw new Error("BREVO_API_KEY is missing in environment variables.");
  }
  if (!senderEmail) {
    throw new Error("BREVO_SENDER_EMAIL is missing in environment variables.");
  }

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; color: #111827;">
      <div style="font-size: 12px; font-weight: 700; color: #ea580c; text-transform: uppercase; letter-spacing: 0.05em;">
        ${senderName} • Password Reset
      </div>
      <h2 style="margin: 8px 0 12px; font-size: 20px;">Password Reset OTP</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #374151;">
        Namaste ${toName || "Customer"}, apne account ka password reset karne ke liye niche diya gaya 6-digit OTP use karein:
      </p>
      <div style="background: #fff7ed; border: 1px dashed #f97316; border-radius: 10px; padding: 14px; text-align: center; margin: 16px 0;">
        <span style="font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #c2410c;">${otp}</span>
      </div>
      <p style="margin: 0 0 8px; font-size: 13px; color: #4b5563;">
        Yeh OTP <strong>10 minutes</strong> tak valid hai.
      </p>
      <p style="margin: 0; font-size: 12px; color: #6b7280;">
        Agar aapne yeh request nahi ki hai, toh is email ko ignore karein — aapka password safe hai.
      </p>
    </div>
  `;

  const response = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify({
      sender: {
        name: senderName,
        email: senderEmail,
      },
      to: [
        {
          email: toEmail,
          name: toName || "Customer",
        },
      ],
      subject: `${otp} is your ${senderName} Password Reset OTP`,
      htmlContent,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Brevo OTP email failed (${response.status}): ${errorBody}`);
  }

  return response.json();
};