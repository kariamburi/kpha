function escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));
}
export function joiningPaymentEmailHtml({ applicantName, categoryName, fees, paymentUrl }: { applicantName: string | null; categoryName: string; fees: { registration: number; annual: number; total: number }; paymentUrl: string }) {
    const money = (value: number) => `KSh ${value.toLocaleString("en-KE")}`;
    return `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#111"><h2 style="color:#C1121F">Membership Application Approved for Payment</h2><p>Dear ${escapeHtml(applicantName || "Applicant")},</p><p>Your application has been reviewed and approved for payment.</p><p>Category: <strong>${escapeHtml(categoryName)}</strong></p><p>One-time registration fee: ${money(fees.registration)}<br>Annual membership fee: ${money(fees.annual)}<br><strong>Total payable: ${money(fees.total)}</strong></p><p><a href="${escapeHtml(paymentUrl)}" style="background:#C1121F;color:white;padding:12px 20px;text-decoration:none;border-radius:8px">Pay Securely</a></p><p>Regards,<br>AHPK Secretariat</p></div>`;
}
