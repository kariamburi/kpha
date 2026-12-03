"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";

import { sendMail } from "@/lib/mail";
import { joiningPaymentEmailHtml } from "@/app/apply/joining-payment-email";
import { applicationFees } from "@/app/apply/membership-fees";
import { prisma } from "@/lib/prisma";
import { createAuditLog } from "@/lib/audit";
import { getAuthUser } from "@/lib/auth";
import { canApproveApplications } from "@/lib/roles";
import { missingApplicationRequirements } from "@/app/apply/application-validation";

import { activateMembership, verifyJoiningPayment, sendMembershipWelcome } from "@/app/apply/activate-membership";

export async function approveApplicationForPayment(applicationId: string) {
    const actor = await getAuthUser();
    if (!actor || !canApproveApplications(actor.adminRole)) return { ok: false, error: "Unauthorized." };
    const application = await prisma.membershipApplication.findUnique({
        where: { id: applicationId }, include: { category: true },
    });
    if (!application?.category || application.archivedAt) return { ok: false, error: "Application or category not found." };
    if (application.reviewStatus !== "SUBMITTED") return { ok: false, error: "Only submitted applications can be reviewed." };
    const missing = missingApplicationRequirements(application);
    if (missing.length) return { ok: false, error: `Missing requirements: ${missing.join(", ")}.` };
    const token = crypto.randomBytes(32).toString("hex");
    const fees = applicationFees(application);
    const free = fees.minor <= 0;
    const alreadyPaid = application.paymentStatus === "PAID";
    const updated = await prisma.membershipApplication.updateMany({
        where: { id: applicationId, archivedAt: null, reviewStatus: "SUBMITTED" },
        data: { reviewStatus: "APPROVED", reviewedAt: new Date(),
                paymentToken: (free || alreadyPaid) ? null : token,
                quotedRegistrationFee: fees.registration, quotedAnnualFee: fees.annual,
                ...(free && !alreadyPaid ? { paymentStatus: "PAID", paymentReference: `FREE-${applicationId}` } : {}) },
    });
    if (updated.count !== 1) return { ok: false, error: "Review status changed. Reload and try again." };
    await createAuditLog({ action: "APPLICATION_REVIEW_APPROVED", entityType: "MembershipApplication", entityId: applicationId });
    if (!free && !alreadyPaid && application.email) {
        const base = process.env.NEXT_PUBLIC_APP_URL;
        if (!base) return { ok: true, message: "Review approved, but NEXT_PUBLIC_APP_URL is missing: payment email not sent." };
        try {
            await sendMail({ to: application.email,
                subject: "AHPK Membership Application Approved – Payment Instructions",
                html: joiningPaymentEmailHtml({
                    applicantName: application.fullName,
                    categoryName: application.category.name,
                    fees: applicationFees(application),
                    paymentUrl: `${base.replace(/\/$/, "")}/apply/pay/${token}`,
                }),
            });
        } catch (error) { console.error("REVIEW_PAYMENT_EMAIL_ERROR", error); return { ok: true, message: "Review approved; email could not be sent. Please contact technical support to resend payment instructions." }; }
    }
    if (free || alreadyPaid) return approveApplication(applicationId);
    revalidateApprovalPages(applicationId);
    return { ok: true, message: "Application reviewed and payment link sent to applicant." };
}
/** Resend the existing review-approved payment invitation without changing approval. */
export async function resendApplicationPaymentEmail(applicationId: string) {
    const actor = await getAuthUser();
    if (!actor || !canApproveApplications(actor.adminRole)) {
        return { ok: false, error: "Unauthorized." };
    }

    const application = await prisma.membershipApplication.findUnique({
        where: { id: applicationId },
        include: { category: true },
    });
    if (!application?.category || application.archivedAt) return { ok: false, error: "Application or category not found." };
    if (application.reviewStatus !== "APPROVED") {
        return { ok: false, error: "Approve the review before sending payment instructions." };
    }
    if (application.status === "APPROVED" || application.paymentStatus === "PAID") {
        return { ok: false, error: "Membership is already paid or activated." };
    }
    if (applicationFees(application).minor <= 0) {
        return { ok: false, error: "This category does not require payment." };
    }
    const recipient = application.email?.trim();
    if (!recipient) return { ok: false, error: "Applicant has no email address." };

    const base = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
    if (!base) return { ok: false, error: "NEXT_PUBLIC_APP_URL is missing from the server environment." };
    if (!/^https?:\/\//i.test(base)) {
        return { ok: false, error: "NEXT_PUBLIC_APP_URL must be an absolute http(s) URL." };
    }
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
        return { ok: false, error: "SMTP_HOST, SMTP_USER or SMTP_PASS is missing in .env." };
    }

    // Reuse the original token; only create one when none exists.
    let token = application.paymentToken;
    if (!token) {
        const candidate = crypto.randomBytes(32).toString("hex");
        const updated = await prisma.membershipApplication.updateMany({
            where: {
                id: applicationId,
                archivedAt: null,
                reviewStatus: "APPROVED",
                paymentStatus: { not: "PAID" },
                paymentToken: null,
            },
            data: { paymentToken: candidate },
        });
        if (updated.count === 1) token = candidate;
        else {
            const current = await prisma.membershipApplication.findUnique({
                where: { id: applicationId },
                select: { paymentToken: true, reviewStatus: true, paymentStatus: true },
            });
            if (current?.reviewStatus !== "APPROVED" || current.paymentStatus === "PAID") {
                return { ok: false, error: "Application state changed. Refresh and retry." };
            }
            token = current?.paymentToken;
        }
    }
    if (!token) return { ok: false, error: "Unable to prepare payment link. Refresh and retry." };

    const url = `${base}/apply/pay/${token}`;
    try {
        await sendMail({
            to: recipient,
            subject: "AHPK Membership Application Approved – Payment Instructions",
            html: joiningPaymentEmailHtml({
                applicantName: application.fullName,
                categoryName: application.category.name,
                fees: applicationFees(application),
                paymentUrl: url,
            }),
        });
        await createAuditLog({
            action: "APPLICATION_PAYMENT_EMAIL_RESENT",
            entityType: "MembershipApplication",
            entityId: applicationId,
            metadata: { recipient },
        });
        return { ok: true, message: `Payment instructions accepted by SMTP for ${recipient}. Check inbox and spam folder.` };
    } catch (error) {
        console.error("REVIEW_PAYMENT_EMAIL_RESEND_ERROR", { applicationId, error });
        return { ok: false, error: "Email sending failed. Check the Next.js terminal for REVIEW_PAYMENT_EMAIL_RESEND_ERROR and verify SMTP settings." };
    }
}

export async function approveApplication(applicationId: string) {
    const actor = await getAuthUser();
    if (!actor || !canApproveApplications(actor.adminRole)) return {ok:false,error:"Unauthorized."};
    try {
        const a = await prisma.membershipApplication.findUnique({where:{id:applicationId},include:{category:true}});
        if (!a || a.archivedAt || a.paymentStatus !== "PAID") return {ok:false,error:"Payment must be confirmed first."};
        const payment = a.status !== "APPROVED" && applicationFees(a).minor > 0 && a.paymentReference ? await verifyJoiningPayment(a.paymentReference) : undefined;
        const result = await activateMembership(applicationId,payment);
        revalidateApprovalPages(applicationId);
        if (result.state === "review") return {ok:false,error:result.reason || "Manual reconciliation required."};
        return {ok:true,message:result.emailSent === false ? "Membership active; welcome email failed. Use Resend Welcome Email." : "Membership is active."};
    } catch(error) { console.error("ACTIVATION_RECOVERY_ERROR",error); return {ok:false,error:"Activation could not be completed. Check payment and server logs."}; }
}

export async function resendWelcomeEmail(applicationId: string) {
    const actor = await getAuthUser();
    if (!actor || !canApproveApplications(actor.adminRole)) return {ok:false,error:"Unauthorized."};
    try {
        const sent = await sendMembershipWelcome(applicationId);
        return sent ? {ok:true,message:"Welcome email sent or previously delivered to SMTP."} : {ok:false,error:"Email unavailable or another attempt is in progress. Check server logs."};
    } catch(error) { console.error("WELCOME_RECOVERY_ERROR",error); return {ok:false,error:"Unable to send welcome email."}; }
}

export async function rejectApplication(
    applicationId: string,
) {
    try {
        const actor = await getAuthUser();
        if (!actor || !canApproveApplications(actor.adminRole)) return { ok: false, error: "Unauthorized." };
        if (!applicationId) {
            return {
                ok: false,
                error:
                    "Application ID is required.",
            };
        }

        const application =
            await prisma.membershipApplication.findUnique({
                where: {
                    id:
                        applicationId,
                },
            });

        if (!application || application.archivedAt) {
            return {
                ok: false,
                error:
                    "Application not found.",
            };
        }

        if (application.status === "APPROVED" || application.reviewStatus === "APPROVED") {
            return { ok: false, error: "A reviewed or activated application cannot be rejected." };
        }

        if (
            application.status ===
            "REJECTED"
        ) {
            return {
                ok: true,
                message:
                    "Application is already rejected.",
            };
        }

        const rejectedApplication =
            await prisma.membershipApplication.update({
                where: {
                    id:
                        applicationId,
                },

                data: {
                    status: "REJECTED",
                    reviewStatus: "REJECTED",
                },
            });

        try {
            await createAuditLog({
                action:
                    "APPLICATION_REJECTED",

                entityType:
                    "MembershipApplication",

                entityId:
                    rejectedApplication.id,

                metadata: {
                    applicantEmail:
                        rejectedApplication.email,

                    applicantName:
                        rejectedApplication.fullName,

                    dataProtectionConsent:
                        rejectedApplication
                            .dataProtectionConsent,

                    consentedAt:
                        rejectedApplication
                            .consentedAt,
                },
            });
        } catch (auditError) {
            console.error(
                "APPLICATION_REJECTION_AUDIT_ERROR",
                auditError,
            );
        }

        revalidatePath(
            `/dashboard/applications/${applicationId}`,
        );

        revalidatePath(
            "/dashboard/applications",
        );

        revalidatePath(
            "/dashboard/audit-logs",
        );

        return {
            ok: true,
            message:
                "Application rejected successfully.",
        };
    } catch (error) {
        console.error(
            "REJECT_APPLICATION_ERROR",
            error,
        );

        return {
            ok: false,
            error:
                error instanceof Error
                    ? error.message
                    : "Failed to reject application.",
        };
    }
}

function revalidateApprovalPages(
    applicationId: string,
) {
    revalidatePath(
        `/dashboard/applications/${applicationId}`,
    );

    revalidatePath(
        "/dashboard/applications",
    );

    revalidatePath(
        "/dashboard/members",
    );

    revalidatePath(
        "/dashboard/certificates",
    );

    revalidatePath(
        "/dashboard/audit-logs",
    );

    revalidatePath(
        "/directory",
    );
}