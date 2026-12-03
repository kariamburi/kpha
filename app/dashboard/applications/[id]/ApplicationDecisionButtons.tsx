"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
    approveApplication,
    approveApplicationForPayment,
    resendApplicationPaymentEmail,
    rejectApplication,
    resendWelcomeEmail,
} from "./actions";

export default function ApplicationDecisionButtons({
    applicationId,
    status,
    reviewStatus,
    paymentStatus,
}: {
    applicationId: string;
    status: string;
    reviewStatus: string;
    paymentStatus: string;
}) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const approved = status === "APPROVED";
    const rejected = status === "REJECTED";

    function handleApprove() {
        setError("");
        setSuccess("");

        startTransition(async () => {
            try {
                const res: any =
                    await (reviewStatus === "SUBMITTED" ? approveApplicationForPayment(applicationId) : approveApplication(applicationId));

                if (!res?.ok) {
                    setError(
                        res?.error ||
                        "Failed to approve application."
                    );
                    return;
                }

                setSuccess(
                    res.message ||
                    "Application approved successfully."
                );

                router.refresh();
            } catch (error) {
                console.error(
                    "APPROVE_APPLICATION_CLIENT_ERROR",
                    error
                );

                setError(
                    "A server error occurred while approving the application."
                );
            }
        });
    }

    function handleResendPaymentEmail() {
        setError("");
        setSuccess("");
        startTransition(async () => {
            try {
                const res = await resendApplicationPaymentEmail(applicationId);
                if (!res.ok) {
                    setError(res.error || "Failed to resend payment email.");
                    return;
                }
                setSuccess(res.message || "Payment email resent.");
                router.refresh();
            } catch (error) {
                console.error("PAYMENT_EMAIL_RESEND_CLIENT_ERROR", error);
                setError("Unable to resend email. Check the server logs.");
            }
        });
    }

    function handleReject() {
        setError("");
        setSuccess("");

        startTransition(async () => {
            try {
                const res: any =
                    await rejectApplication(applicationId);

                if (!res?.ok) {
                    setError(
                        res?.error ||
                        "Failed to reject application."
                    );
                    return;
                }

                setSuccess(
                    res.message ||
                    "Application rejected successfully."
                );

                router.refresh();
            } catch (error) {
                console.error(
                    "REJECT_APPLICATION_CLIENT_ERROR",
                    error
                );

                setError(
                    "A server error occurred while rejecting the application."
                );
            }
        });
    }

    return (
        <div className="mt-5">
            {error && (
                <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
                    {error}
                </div>
            )}

            {success && (
                <div className="mb-4 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-bold text-green-700">
                    {success}
                </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-black text-slate-900">
                    Application Review &amp; Activation
                </p>

                <p className="mt-1 text-xs font-semibold text-slate-500">
                    Approve the review to request payment. Verified payment activates membership automatically. Use activation recovery only for previously paid applications.
                </p>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <button
                        type="button"
                        disabled={pending || approved || reviewStatus === "REJECTED" || reviewStatus === "DRAFT" || (reviewStatus === "APPROVED" && paymentStatus !== "PAID")}
                        onClick={handleApprove}
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-green-600 px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <CheckIcon />

                        {approved
                            ? "Already Approved"
                            : pending
                                ? "Please wait..."
                                : reviewStatus === "SUBMITTED"
                                    ? "Approve Review & Request Payment"
                                    : reviewStatus === "APPROVED" && paymentStatus !== "PAID"
                                        ? "Awaiting Payment"
                                        : "Retry Membership Activation"}
                    </button>

                    <button
                        type="button"
                        disabled={pending || rejected || approved || reviewStatus !== "SUBMITTED"}
                        onClick={handleReject}
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <XIcon />

                        {rejected
                            ? "Already Rejected"
                            : pending
                                ? "Please wait..."
                                : "Reject Application"}
                    </button>
                </div>
            </div>
                {reviewStatus === "APPROVED" && paymentStatus !== "PAID" && !approved && !rejected && (
                    <button
                        type="button"
                        disabled={pending}
                        onClick={handleResendPaymentEmail}
                        className="mt-3 w-full rounded-xl border border-[#C1121F] bg-white px-5 py-3 text-sm font-black text-[#C1121F] hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {pending ? "Please wait..." : "Resend Payment Email"}
                    </button>
                )}
                {approved && <button type="button" disabled={pending} onClick={() => {setError("");setSuccess("");startTransition(async () => {try {const r = await resendWelcomeEmail(applicationId); if(r.ok) setSuccess(r.message || "Email sent."); else setError(r.error || "Unable to send email.");} catch {setError("Unable to send email.");}});}} className="mt-3 w-full rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold">Retry Welcome Email</button>}
        </div>
    );
}

function CheckIcon() {
    return (
        <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={3}
        >
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
            />
        </svg>
    );
}

function XIcon() {
    return (
        <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={3}
        >
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
            />
        </svg>
    );
}