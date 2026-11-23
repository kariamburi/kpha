"use server";

import { prisma } from "@/lib/prisma";
import { currentDraftId, setDraftSession } from "@/lib/application-draft-session";
import { missingApplicationRequirements, normalizeIdentity } from "./application-validation";
import { createAuditLog } from "@/lib/audit";
import { notifyAdminsOfPendingApplication } from "@/lib/application-notifications";

type DraftPayload = {
    applicationId?: string;

    data: {
        fullName?: string;
        email?: string;
        phone?: string;
        idNumber?: string;

        categoryId?: string;

        qualification?: string;
        institution?: string;

        position?: string;
        employer?: string;

        experience?: string;

        dataProtectionConsent?: boolean;

        idDocumentUrl?: string;
        qualificationDocUrl?: string;
        cvDocumentUrl?: string;
    };
};

export async function saveApplicationDraft(
    payload: DraftPayload,
) {
    try {
        // Do not let the public application flow edit a previously completed record.
        const authorizedDraftId = await currentDraftId();
        if (payload.applicationId) {
            if (authorizedDraftId !== payload.applicationId) {
                return { ok: false, error: "Your draft session has expired. Use Continue Saved Application to verify your email." };
            }
            const current = await prisma.membershipApplication.findUnique({
                where: { id: payload.applicationId },
                select: { paymentStatus: true, reviewStatus: true },
            });
            if (!current) return { ok: false, error: "Application not found." };
            if (current.reviewStatus !== "DRAFT") {
                return { ok: false, error: "This application has already been submitted and cannot be edited." };
            }
        } else {
            // Preliminary protection only: add a DB uniqueness constraint.
            // Never automatically return an existing application's ID to an unauthenticated user.
            const id = normalizeIdentity(payload.data.idNumber);
            const email = (payload.data.email || "").trim().toLowerCase();
            const existing = await prisma.membershipApplication.findFirst({
                where: { OR: [
                    ...(id ? [{ idNumber: { equals: id } }] : []),
                    ...(email ? [{ email: { equals: email } }] : []),
                ] }, select: { id: true },
            });
            if (existing) {
                return { ok: false, error: "An application already exists with these details. Use Continue Saved Application to recover your draft by email." };
            }
        }

        const consent =
            Boolean(
                payload.data
                    .dataProtectionConsent,
            );

        /*
         * We preserve the first consent timestamp.
         *
         * If an existing application already has
         * consentedAt, do not replace it every time
         * the draft is saved.
         */
        let existingConsentedAt:
            | Date
            | null = null;

        if (payload.applicationId) {
            const existing =
                await prisma.membershipApplication.findUnique({
                    where: {
                        id:
                            payload.applicationId,
                    },

                    select: {
                        consentedAt:
                            true,
                    },
                });

            existingConsentedAt =
                existing?.consentedAt ||
                null;
        }

        const data = {
            fullName:
                payload.data.fullName ||
                null,

            email:
                payload.data.email?.trim().toLowerCase() ||
                null,

            phone:
                payload.data.phone ||
                null,

            idNumber:
                normalizeIdentity(payload.data.idNumber) ||
                null,

            categoryId:
                payload.data
                    .categoryId ||
                null,

            /*
             * Education
             */
            qualification:
                payload.data
                    .qualification ||
                null,

            institution:
                payload.data
                    .institution ||
                null,

            /*
             * Current employment
             */
            position:
                payload.data.position ||
                null,

            employer:
                payload.data.employer ||
                null,

            /*
             * Professional experience
             * Free-text, not years.
             */
            experience:
                payload.data
                    .experience ||
                null,

            /*
             * Data protection consent
             */
            dataProtectionConsent:
                consent,

            consentedAt:
                consent
                    ? existingConsentedAt ||
                    new Date()
                    : null,

            /*
             * Documents
             *
             * Keep existing uploaded values when
             * fields are omitted from a draft save.
             */
            idDocumentUrl:
                payload.data
                    .idDocumentUrl ||
                undefined,

            qualificationDocUrl:
                payload.data
                    .qualificationDocUrl ||
                undefined,

            cvDocumentUrl:
                payload.data
                    .cvDocumentUrl ||
                undefined,
        };

        const isNew =
            !payload.applicationId;

        const application =
            payload.applicationId
                ? await prisma.membershipApplication.update({
                    where: {
                        id:
                            payload.applicationId,
                    },

                    data,
                })
                : await prisma.membershipApplication.create({
                    data,
                });

        if (isNew) {
            await createAuditLog({
                action:
                    "APPLICATION_DRAFT_CREATED",

                entityType:
                    "MembershipApplication",

                entityId:
                    application.id,

                metadata: {
                    fullName:
                        application.fullName,

                    email:
                        application.email,

                    phone:
                        application.phone,
                },
            });
        }

        await setDraftSession(application.id);
        return {
            ok: true,
            applicationId: application.id,
        };
    } catch (error) {
        console.error(
            "SAVE_APPLICATION_DRAFT_ERROR",
            error,
        );

        return {
            ok: false,
            error:
                "Failed to save application",
        };
    }
}

/** Applicant submits for review. Payment is deliberately not collected here. */
export async function submitApplication(applicationId: string) {
    if ((await currentDraftId()) !== applicationId) return { ok: false, error: "Please verify your email to continue this application." };
    if (!applicationId) return { ok: false, error: "Application reference is required." };
    const application = await prisma.membershipApplication.findUnique({
        where: { id: applicationId }, include: { category: true },
    });
    if (!application?.category) return { ok: false, error: "Application or membership category not found." };
    if (application.reviewStatus === "SUBMITTED" || application.reviewStatus === "APPROVED") {
        return { ok: true, applicationId };
    }
    if (application.reviewStatus !== "DRAFT") return { ok: false, error: "This application is not open for submission." };
    const missing = missingApplicationRequirements(application);
    if (missing.length) return { ok: false, error: `Complete these requirements: ${missing.join(", ")}.` };
    const result = await prisma.membershipApplication.updateMany({
        where: { id: applicationId, reviewStatus: "DRAFT" },
        data: { reviewStatus: "SUBMITTED", submittedAt: new Date(), consentedAt: application.consentedAt ?? new Date() },
    });
    if (result.count !== 1) return { ok: false, error: "Application submission state changed. Please contact AHPK." };
    await createAuditLog({ action: "APPLICATION_SUBMITTED_FOR_REVIEW", entityType: "MembershipApplication", entityId: applicationId });
    try {
        await notifyAdminsOfPendingApplication({
            applicationId, fullName: application.fullName, email: application.email,
            phone: application.phone, categoryName: application.category.name,
            position: application.position, employer: application.employer,
        });
    } catch (error) { console.error("APPLICATION_REVIEW_NOTIFICATION_ERROR", error); }
    return { ok: true, applicationId };
}

/** Legacy method name retained for callers; all categories now submit without charging. */
export async function completeFreeApplication(applicationId: string) {
    return submitApplication(applicationId);
}

/** Returns only the draft belonging to the applicant's signed HTTP-only session. */
export async function getMyApplicationDraft() {
    const id = await currentDraftId();
    if (!id) return null;
    const draft = await prisma.membershipApplication.findUnique({
        where: { id },
        select: {
            id: true, reviewStatus: true, fullName: true, email: true, phone: true,
            idNumber: true, categoryId: true, qualification: true, institution: true,
            position: true, employer: true, experience: true, dataProtectionConsent: true,
            idDocumentUrl: true, qualificationDocUrl: true, cvDocumentUrl: true,
        },
    });
    if (!draft || draft.reviewStatus !== "DRAFT") return null;
    return { ...draft, applicationId: draft.id };
}
