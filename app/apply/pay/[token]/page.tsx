import { prisma } from "@/lib/prisma";
import PaymentButton from "./PaymentButton";
import { notFound } from "next/navigation";
export default async function ApprovedPaymentPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    const app = await prisma.membershipApplication.findUnique({ where: { paymentToken: token }, include: { category: true } });
    if (!app || !app.category || app.reviewStatus !== "APPROVED") notFound();
    return <main className="mx-auto max-w-xl px-5 py-16"><h1 className="text-3xl font-black">AHPK Membership Payment</h1>
        <p className="mt-4">Your membership application has been approved for payment.</p>
        <p className="mt-3 font-semibold">Category: {app.category.name}</p>
        <p className="mt-3 text-2xl font-black">KSh {app.category.annualFee.toLocaleString("en-KE")}</p>
        {app.paymentStatus === "PAID" ? <p className="mt-5">Payment already confirmed.</p> : <PaymentButton paymentToken={token} />}
        <p className="mt-5 text-sm text-slate-600">Membership is activated after payment verification and final processing.</p>
    </main>;
}
