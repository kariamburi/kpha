/** Branded, table-based HTML for AHPK review-approved membership payment invitations. */
function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char] ?? char));
}

type PaymentInvitation = {
    applicantName?: string | null;
    categoryName: string;
    annualFee: number;
    paymentUrl: string;
};

export function paymentInvitationEmailHtml({
    applicantName,
    categoryName,
    annualFee,
    paymentUrl,
}: PaymentInvitation): string {
    const name = escapeHtml(applicantName?.trim() || "Applicant");
    const category = escapeHtml(categoryName);
    const fee = `KSh ${annualFee.toLocaleString("en-KE")}`;
    const url = new URL(paymentUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
        throw new Error("Invalid payment URL protocol.");
    }
    const safeUrl = escapeHtml(url.toString());
    const row = (label: string, value: string) => `
        <tr>
          <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;color:#64748b;font-size:13px;width:42%;">${label}</td>
          <td style="padding:12px 14px;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:700;">${value}</td>
        </tr>`;
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;"><tr><td align="center">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:640px;background:#ffffff;border-top:5px solid #C1121F;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;border-collapse:collapse;">
      <tr><td style="padding:26px 28px 12px;">
        <div style="font-size:12px;font-weight:700;letter-spacing:2px;color:#C1121F;">AHPK MEMBERSHIP PORTAL</div>
        <h1 style="font-size:24px;line-height:1.3;margin:12px 0 6px;color:#111111;">Your application has passed review</h1>
        <p style="font-size:14px;line-height:1.7;color:#475569;margin:0 0 12px;">Dear ${name},</p>
        <p style="font-size:14px;line-height:1.7;color:#334155;margin:0;">The AHPK Secretariat has reviewed and approved your membership application. Please complete payment of the approved annual membership fee to proceed with membership activation.</p>
      </td></tr>
      <tr><td style="padding:8px 28px 0;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;border:1px solid #e5e7eb;background:#fafafa;">
          ${row("Review decision", '<span style="color:#15803d;">APPROVED</span>')}
          ${row("Membership category", category)}
          ${row("Annual membership fee", fee)}
          ${row("Payment status", "AWAITING PAYMENT")}
        </table>
      </td></tr>
      <tr><td align="left" style="padding:26px 28px 10px;">
        <a href="${safeUrl}" style="display:inline-block;background:#C1121F;border-radius:5px;padding:14px 22px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;">Continue to Secure Payment</a>
      </td></tr>
      <tr><td style="padding:4px 28px 20px;">
        <p style="font-size:13px;line-height:1.7;color:#475569;margin:0 0 12px;">Your membership will be activated after payment has been verified and final processing is complete.</p>
        <p style="font-size:12px;line-height:1.6;color:#64748b;margin:0 0 5px;">If the button does not open, copy and paste this secure link into your browser:</p>
        <p style="font-size:12px;line-height:1.6;word-break:break-all;margin:0 0 14px;"><a href="${safeUrl}" style="color:#C1121F;text-decoration:underline;">${safeUrl}</a></p>
        <p style="font-size:12px;color:#64748b;line-height:1.6;margin:0;">If you did not apply for membership, you may disregard this message. Do not share your payment link.</p>
      </td></tr>
      <tr><td style="background:#111111;color:#ffffff;padding:18px 28px;font-size:12px;line-height:1.7;">Regards,<br><strong>AHPK Secretariat</strong><br><span style="color:#d1d5db;">Association of Hotel Professionals of Kenya</span></td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}
