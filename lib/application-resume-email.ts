/** Branded AHPK email for secure, one-time application draft continuation links. */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
}

export function applicationResumeEmailHtml({ resumeUrl }: { resumeUrl: string }): string {
  const url = new URL(resumeUrl);
  if (!(["https:", "http:"].includes(url.protocol))) {
    throw new Error("Invalid resume URL protocol.");
  }
  const safeUrl = escapeHtml(url.toString());

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">
    <tr><td align="center">
      <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:640px;background:#ffffff;border-top:5px solid #C1121F;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;border-collapse:collapse;">
        <tr><td style="padding:28px 28px 14px;">
          <div style="font-size:12px;font-weight:700;letter-spacing:2px;color:#C1121F;">AHPK MEMBERSHIP PORTAL</div>
          <h1 style="font-size:24px;line-height:1.35;margin:12px 0 14px;color:#111111;">Continue your membership application</h1>
          <p style="font-size:14px;line-height:1.7;color:#475569;margin:0 0 14px;">Dear Applicant,</p>
          <p style="font-size:14px;line-height:1.7;color:#334155;margin:0;">We received a request to continue your saved AHPK membership application. Your information is saved, so you can return to your application without starting again.</p>
        </td></tr>
        <tr><td style="padding:10px 28px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb;background:#fafafa;">
            <tr><td style="padding:14px 16px;color:#334155;font-size:13px;line-height:1.7;"><strong style="color:#111827;">Secure continuation link</strong><br>This link expires in <strong>15 minutes</strong> and can be used <strong>only once</strong>.</td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:26px 28px 12px;">
          <a href="${safeUrl}" style="display:inline-block;background:#C1121F;border-radius:5px;padding:14px 22px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;">Continue Application</a>
        </td></tr>
        <tr><td style="padding:4px 28px 26px;">
          <p style="font-size:13px;line-height:1.7;color:#475569;margin:0 0 14px;">If the button does not work, copy and paste the secure link below into your browser:</p>
          <p style="font-size:12px;line-height:1.6;word-break:break-all;overflow-wrap:anywhere;margin:0 0 16px;"><a href="${safeUrl}" style="color:#C1121F;text-decoration:underline;">${safeUrl}</a></p>
          <p style="font-size:12px;color:#64748b;line-height:1.7;margin:0;">If you did not request this email, you can safely ignore it. For your protection, do not share this link with anyone.</p>
        </td></tr>
        <tr><td style="background:#111111;color:#ffffff;padding:18px 28px;font-size:12px;line-height:1.7;">Regards,<br><strong>AHPK Secretariat</strong><br><span style="color:#d1d5db;">Association of Hotel Professionals of Kenya</span></td></tr>
      </table>
      <p style="font-size:11px;line-height:1.6;color:#64748b;margin:16px 0 0;">This message was sent automatically by the AHPK Membership Portal.</p>
    </td></tr>
  </table>
</body>
</html>`;
}
