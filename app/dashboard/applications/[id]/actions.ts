"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";

import { sendMail } from "@/lib/mail";
import { paymentInvitationEmailHtml } from "@/lib/application-payment-email";
import { prisma } from "@/lib/prisma";
import { createAuditLog } from "@/lib/audit";
import { getAuthUser } from "@/lib/auth";
import { canApproveApplications } from "@/lib/roles";
import { missingApplicationRequirements } from "@/app/apply/application-validation";

async function generateMemberNumber() {
    const year =
        new Date().getFullYear();

    const lastMember =
        await prisma.member.findFirst({
            where: {
                memberNumber: {
                    startsWith:
                        `AHPK-${year}-`,
                },
            },

            orderBy: {
                memberNumber:
                    "desc",
            },

            select: {
                memberNumber:
                    true,
            },
        });

    let nextNumber = 1;

    if (
        lastMember?.memberNumber
    ) {
        const currentNumber =
            Number(
                lastMember.memberNumber
                    .split("-")
                    .pop(),
            );

        if (
            !Number.isNaN(
                currentNumber,
            )
        ) {
            nextNumber =
                currentNumber + 1;
        }
    }

    return `AHPK-${year}-${String(
        nextNumber,
    ).padStart(5, "0")}`;
}

async function generateCertificateNumber() {
    const year =
        new Date().getFullYear();

    const lastCertificate =
        await prisma.certificate.findFirst({
            where: {
                certificateNumber: {
                    startsWith:
                        `CERT-${year}-`,
                },
            },

            orderBy: {
                certificateNumber:
                    "desc",
            },

            select: {
                certificateNumber:
                    true,
            },
        });

    let nextNumber = 1;

    if (
        lastCertificate?.certificateNumber
    ) {
        const currentNumber =
            Number(
                lastCertificate
                    .certificateNumber
                    .split("-")
                    .pop(),
            );

        if (
            !Number.isNaN(
                currentNumber,
            )
        ) {
            nextNumber =
                currentNumber + 1;
        }
    }

    return `CERT-${year}-${String(
        nextNumber,
    ).padStart(5, "0")}`;
}

function generateVerificationCode() {
    return `AHPK-${crypto
        .randomUUID()
        .slice(0, 8)
        .toUpperCase()}`;
}

export async function approveApplicationForPayment(applicationId: string) {
    const actor = await getAuthUser();
    if (!actor || !canApproveApplications(actor.adminRole)) return { ok: false, error: "Unauthorized." };
    const application = await prisma.membershipApplication.findUnique({
        where: { id: applicationId }, include: { category: true },
    });
    if (!application?.category) return { ok: false, error: "Application or category not found." };
    if (application.reviewStatus !== "SUBMITTED") return { ok: false, error: "Only submitted applications can be reviewed." };
    const missing = missingApplicationRequirements(application);
    if (missing.length) return { ok: false, error: `Missing requirements: ${missing.join(", ")}.` };
    const token = crypto.randomBytes(32).toString("hex");
    const free = application.category.annualFee <= 0;
    const alreadyPaid = application.paymentStatus === "PAID";
    const updated = await prisma.membershipApplication.updateMany({
        where: { id: applicationId, reviewStatus: "SUBMITTED" },
        data: { reviewStatus: "APPROVED", reviewedAt: new Date(),
                paymentToken: (free || alreadyPaid) ? null : token,
                ...(free ? { paymentStatus: "PAID", paymentReference: `FREE-${applicationId}` } : {}) },
    });
    if (updated.count !== 1) return { ok: false, error: "Review status changed. Reload and try again." };
    await createAuditLog({ action: "APPLICATION_REVIEW_APPROVED", entityType: "MembershipApplication", entityId: applicationId });
    if (!free && !alreadyPaid && application.email) {
        const base = process.env.NEXT_PUBLIC_APP_URL;
        if (!base) return { ok: true, message: "Review approved, but NEXT_PUBLIC_APP_URL is missing: payment email not sent." };
        try {
            await sendMail({ to: application.email,
                subject: "AHPK Membership Application Approved – Payment Instructions",
                html: paymentInvitationEmailHtml({
                    applicantName: application.fullName,
                    categoryName: application.category.name,
                    annualFee: application.category.annualFee,
                    paymentUrl: `${base.replace(/\/$/, "")}/apply/pay/${token}`,
                }),
            });
        } catch (error) { console.error("REVIEW_PAYMENT_EMAIL_ERROR", error); return { ok: true, message: "Review approved; email could not be sent. Please contact technical support to resend payment instructions." }; }
    }
    revalidateApprovalPages(applicationId);
    return { ok: true, message: (free || alreadyPaid) ? "Application reviewed. Membership is ready for final activation." : "Application reviewed and payment link sent to applicant." };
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
    if (!application?.category) return { ok: false, error: "Application or category not found." };
    if (application.reviewStatus !== "APPROVED") {
        return { ok: false, error: "Approve the review before sending payment instructions." };
    }
    if (application.status === "APPROVED" || application.paymentStatus === "PAID") {
        return { ok: false, error: "Membership is already paid or activated." };
    }
    if (application.category.annualFee <= 0) {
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
            html: paymentInvitationEmailHtml({
                applicantName: application.fullName,
                categoryName: application.category.name,
                annualFee: application.category.annualFee,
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

function escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export async function approveApplication(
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

                include: {
                    category:
                        true,
                },
            });

        if (!application) {
            return {
                ok: false,
                error:
                    "Application not found.",
            };
        }

        if (
            !application.categoryId
        ) {
            return {
                ok: false,
                error:
                    "Membership category is required.",
            };
        }

        if (application.reviewStatus !== "APPROVED") {
            return { ok: false, error: "Approve the application review before activating membership." };
        }

        if (
            application.paymentStatus !==
            "PAID"
        ) {
            return {
                ok: false,
                error:
                    "Application cannot be approved before payment is confirmed.",
            };
        }

        /*
         * Require data protection consent before
         * the application can be approved.
         */
        if (
            !application.dataProtectionConsent
        ) {
            return {
                ok: false,
                error:
                    "Application cannot be approved before data protection consent is provided.",
            };
        }

        /*
         * Prevent duplicate approval.
         */
        if (
            application.status ===
            "APPROVED"
        ) {
            return {
                ok: true,
                message:
                    "Application is already approved.",
            };
        }

        /*
         * Check whether a member was already
         * created during a previous approval attempt.
         */
        const existingMember =
            application.email
                ? await prisma.member.findFirst({
                    where: {
                        email: {
                            equals:
                                application.email,

                            mode:
                                "insensitive",
                        },
                    },

                    select: {
                        id:
                            true,

                        memberNumber:
                            true,
                    },
                })
                : null;

        if (existingMember) {
            await prisma.membershipApplication.update({
                where: {
                    id:
                        applicationId,
                },

                data: {
                    status:
                        "APPROVED",
                },
            });

            revalidateApprovalPages(
                applicationId,
            );

            return {
                ok: true,
                message: `Application approved. Existing member ${existingMember.memberNumber} was found.`,
            };
        }

        const memberNumber =
            await generateMemberNumber();

        const certificateNumber =
            await generateCertificateNumber();

        const verificationCode =
            generateVerificationCode();

        const joinDate =
            new Date();

        const membershipYear =
            joinDate.getFullYear();

        const validityStart =
            new Date(
                membershipYear,
                0,
                1,
                0,
                0,
                0,
                0,
            );

        const validityEnd =
            new Date(
                membershipYear,
                11,
                31,
                23,
                59,
                59,
                999,
            );

        const result =
            await prisma.$transaction(
                async (tx) => {
                    /*
                     * =================================================
                     * CREATE MEMBER
                     * =================================================
                     */
                    const member =
                        await tx.member.create({
                            data: {
                                userId:
                                    application.userId ||
                                    null,

                                fullName:
                                    application.fullName ||
                                    "Unnamed Member",

                                email:
                                    application.email,

                                phone:
                                    application.phone,

                                categoryId:
                                    application.categoryId!,

                                memberNumber,

                                /*
                                 * Original joining date.
                                 * Never overwrite on renewal.
                                 */
                                joinDate,

                                /*
                                 * Current membership validity
                                 * ends on 31 December.
                                 */
                                expiryDate:
                                    validityEnd,

                                status:
                                    "ACTIVE",

                                /*
                                 * Current employment
                                 */
                                position:
                                    application.position,

                                employer:
                                    application.employer,
                            },
                        });

                    /*
                     * =================================================
                     * CREATE INITIAL EDUCATION RECORD
                     * =================================================
                     *
                     * Application:
                     * qualification -> education.level
                     * institution   -> education.institution
                     */
                    if (
                        application.qualification ||
                        application.institution
                    ) {
                        await tx.memberEducation.create({
                            data: {
                                memberId:
                                    member.id,

                                level:
                                    application.qualification,

                                institution:
                                    application.institution,

                                /*
                                 * We do not have education year
                                 * or achievement on the initial
                                 * application form yet.
                                 */
                                year:
                                    null,

                                achievement:
                                    null,
                            },
                        });
                    }

                    /*
                     * =================================================
                     * CREATE INITIAL WORK EXPERIENCE RECORD
                     * =================================================
                     *
                     * Application:
                     * employer   -> company
                     * position   -> position
                     * experience -> description
                     *
                     * No "years of experience" field.
                     */
                    if (
                        application.position ||
                        application.employer ||
                        application.experience
                    ) {
                        await tx.memberWorkExperience.create({
                            data: {
                                memberId:
                                    member.id,

                                company:
                                    application.employer,

                                position:
                                    application.position,

                                description:
                                    application.experience,

                                startDate:
                                    null,

                                endDate:
                                    null,

                                /*
                                 * Kept only for legacy DB
                                 * compatibility.
                                 */
                                year:
                                    null,
                            },
                        });
                    }

                    /*
                     * =================================================
                     * CREATE CERTIFICATE
                     * =================================================
                     */
                    const certificate =
                        await tx.certificate.create({
                            data: {
                                memberId:
                                    member.id,

                                certificateNumber,

                                /*
                                 * Calendar-year validity.
                                 */
                                issueDate:
                                    validityStart,

                                expiryDate:
                                    validityEnd,

                                verificationCode,
                            },
                        });

                    /*
                     * =================================================
                     * APPROVE APPLICATION
                     * =================================================
                     */
                    await tx.membershipApplication.update({
                        where: {
                            id:
                                applicationId,
                        },

                        data: {
                            status:
                                "APPROVED",

                            /*
                             * If consent was given but timestamp
                             * is somehow still empty, preserve
                             * a final approval timestamp.
                             */
                            consentedAt:
                                application.consentedAt ||
                                new Date(),
                        },
                    });

                    return {
                        member,
                        certificate,
                    };
                },
            );

        /*
         * Approval should remain successful
         * even if audit logging fails.
         */
        try {
            await createAuditLog({
                action:
                    "APPLICATION_APPROVED",

                entityType:
                    "MembershipApplication",

                entityId:
                    application.id,

                metadata: {
                    memberId:
                        result.member.id,

                    memberNumber:
                        result.member
                            .memberNumber,

                    certificateId:
                        result.certificate
                            .id,

                    certificateNumber:
                        result.certificate
                            .certificateNumber,

                    applicantEmail:
                        application.email,

                    /*
                     * New professional fields
                     */
                    qualification:
                        application.qualification,

                    institution:
                        application.institution,

                    position:
                        application.position,

                    employer:
                        application.employer,

                    professionalExperience:
                        application.experience,

                    /*
                     * Consent audit details
                     */
                    dataProtectionConsent:
                        application.dataProtectionConsent,

                    consentedAt:
                        application.consentedAt,

                    membershipYear,

                    validityStart,

                    validityEnd,
                },
            });
        } catch (auditError) {
            console.error(
                "APPLICATION_APPROVAL_AUDIT_ERROR",
                auditError,
            );
        }

        /*
         * Do not make email failure cause
         * approval failure.
         */
        if (application.email) {
            try {
                await sendMail({
                    to:
                        application.email,

                    subject:
                        "AHPK Membership Application Approved",

                    html: `
                        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#111">
                            <h2 style="color:#C1121F;">
                                Membership Approved
                            </h2>

                            <p>
                                Dear ${application.fullName || "Member"},
                            </p>

                            <p>
                                Congratulations. Your AHPK membership
                                application has been approved.
                            </p>

                            <p>
                                Your member profile and certificate are
                                now available in the member portal.
                            </p>

                            <p>
                                Login using your email address and
                                ID / Passport number.
                            </p>

                            <p>
                                Member Number:
                                <strong>${result.member.memberNumber}</strong>
                            </p>

                            <p>
                                Membership Validity:
                                <strong>
                                    01 January ${membershipYear}
                                    to
                                    31 December ${membershipYear}
                                </strong>
                            </p>

                            <p>
                                Regards,<br />
                                AHPK Secretariat
                            </p>
                        </div>
                    `,
                });

                try {
                    await createAuditLog({
                        action:
                            "APPLICATION_APPROVAL_EMAIL_SENT",

                        entityType:
                            "MembershipApplication",

                        entityId:
                            application.id,

                        metadata: {
                            to:
                                application.email,
                        },
                    });
                } catch (
                auditError
                ) {
                    console.error(
                        "APPROVAL_EMAIL_AUDIT_ERROR",
                        auditError,
                    );
                }
            } catch (
            mailError
            ) {
                console.error(
                    "APPLICATION_APPROVAL_EMAIL_ERROR",
                    mailError,
                );

                /*
                 * Approval remains successful.
                 */
            }
        }

        revalidateApprovalPages(
            applicationId,
        );

        return {
            ok: true,
            message:
                "Application approved successfully.",
        };
    } catch (error) {
        console.error(
            "APPROVE_APPLICATION_ERROR",
            error,
        );

        let errorMessage =
            "Failed to approve application. Check the server logs.";

        if (
            error instanceof Error
        ) {
            if (
                error.message.includes(
                    "Unique constraint failed",
                )
            ) {
                errorMessage =
                    "A member, member number, or certificate with the same details already exists.";
            } else {
                errorMessage =
                    error.message;
            }
        }

        return {
            ok: false,
            error:
                errorMessage,
        };
    }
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

        if (!application) {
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