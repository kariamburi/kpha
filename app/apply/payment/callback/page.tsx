import Link from "next/link";
import { activateMembership, verifyJoiningPayment } from "../../activate-membership";
export const dynamic = "force-dynamic";
export default async function PaymentCallbackPage({searchParams}:{searchParams:Promise<{reference?:string}>}) {
    const {reference} = await searchParams;
    let state: "active" | "review" | "error" = "error";
    let emailSent: boolean | null = null;
    try {
        if (!reference) throw new Error("Missing reference");
        const payment = await verifyJoiningPayment(reference);
        if (!payment.metadata?.applicationId) throw new Error("Missing application ID");
        const result = await activateMembership(payment.metadata.applicationId,payment);
        state = result.state === "review" ? "review" : "active";
        emailSent = result.emailSent;
    } catch(error) { console.error("JOINING_CALLBACK_ERROR",error); }
    return <main className="min-h-screen bg-slate-50 px-4 py-12"><section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-black tracking-widest text-[#C1121F]">AHPK MEMBERSHIP</p>
        <h1 className="mt-4 text-3xl font-black text-slate-950">{state === "active" ? "Congratulations!" : state === "review" ? "Payment Received" : "Payment Verification Incomplete"}</h1>
        <p className="mt-4 leading-relaxed text-slate-600">{state === "active" ? "Your membership has been activated. Log in using your registered email and ID/passport number to download your certificate." : state === "review" ? "Your payment has been recorded. The Secretariat needs to reconcile your application before activation. Please do not pay again." : "We could not complete verification. If you have been charged, do not pay again. Contact the Secretariat with your payment reference."}</p>
        {state === "active" && emailSent === true && <p className="mt-3 text-sm text-green-700">Your welcome email has been sent.</p>}
        {state === "active" && emailSent === false && <p className="mt-3 text-sm text-amber-700">Your account is ready, but the welcome email could not be sent.</p>}
        {state === "active" && <Link href="/member/login" className="mt-6 inline-block rounded-xl bg-[#C1121F] px-6 py-3 font-bold text-white">Access Member Portal</Link>}
        <Link href="/" className="mt-4 block text-sm font-bold text-slate-600">Return to homepage</Link>
    </section></main>;
}
