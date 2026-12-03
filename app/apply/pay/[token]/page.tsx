import { applicationFees } from "@/app/apply/membership-fees";
import { prisma } from "@/lib/prisma";
import PaymentButton from "./PaymentButton";
import { notFound } from "next/navigation";
export default async function ApprovedPaymentPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    const app = await prisma.membershipApplication.findUnique({ where: { paymentToken: token }, include: { category: true } });
    if (!app || app.archivedAt || !app.category || app.reviewStatus !== "APPROVED") notFound();
    const fees = applicationFees(app);
    return <main className="mx-auto max-w-xl px-5 py-16"><h1 className="text-3xl font-black">AHPK Membership Payment</h1>
        <p className="mt-4">Your membership application has been approved for payment.</p>
        <p className="mt-3 font-semibold">Category: {app.category.name}</p>
        <div className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex justify-between gap-3"><span>One-time registration fee</span><strong>KSh {fees.registration.toLocaleString("en-KE")}</strong></div>
            <div className="flex justify-between gap-3"><span>Annual membership fee</span><strong>KSh {fees.annual.toLocaleString("en-KE")}</strong></div>
            <div className="border-t pt-4"><p className="text-sm text-slate-600">Total amount payable</p><p className="mt-1 text-3xl font-black">KSh {fees.total.toLocaleString("en-KE")}</p></div>
        </div>
        {app.paymentStatus === "PAID" ? <p className="mt-5">Payment already confirmed.</p> : <PaymentButton paymentToken={token} />}
        <p className="mt-5 text-sm text-slate-600">Membership is activated automatically after successful payment verification. Your welcome email will explain how to access your certificate.</p>
    </main>;
}
