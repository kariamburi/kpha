import { randomUUID } from "node:crypto";
import { applicationFees } from "@/app/apply/membership-fees";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
    try {
        const {
            paymentToken,
        } = await req.json();

        if (!paymentToken) {
            return NextResponse.json(
                {
                    ok: false,
                    error:
                        "Payment authorization is required",
                },
                {
                    status: 400,
                },
            );
        }

        const application =
            await prisma.membershipApplication.findUnique({
                where: {
                    paymentToken,
                },

                include: {
                    category:
                        true,
                },
            });

        if (
            !application || application.archivedAt ||
            !application.category
        ) {
            return NextResponse.json(
                {
                    ok: false,
                    error:
                        "Application or category not found",
                },
                {
                    status: 404,
                },
            );
        }

        if (application.reviewStatus !== "APPROVED" || application.status === "REJECTED" || application.paymentStatus === "PAID") {
            return NextResponse.json({ ok: false, error: "Payment is available only for reviewed and approved unpaid applications." }, { status: 403 });
        }

        if (!application.email) {
            return NextResponse.json(
                {
                    ok: false,
                    error:
                        "Applicant email is required",
                },
                {
                    status: 400,
                },
            );
        }

        /*
         * =====================================================
         * REQUIRE PROFESSIONAL DETAILS
         * =====================================================
         */

        if (
            !application.qualification ||
            !application.institution ||
            !application.position ||
            !application.employer ||
            !application.experience
        ) {
            return NextResponse.json(
                {
                    ok: false,
                    error:
                        "Please complete education, current employment and professional experience details before payment.",
                },
                {
                    status: 400,
                },
            );
        }

        /*
         * =====================================================
         * REQUIRE DATA PROTECTION CONSENT
         * =====================================================
         */

        if (
            !application.dataProtectionConsent
        ) {
            return NextResponse.json(
                {
                    ok: false,
                    error:
                        "Data protection consent is required before payment.",
                },
                {
                    status: 400,
                },
            );
        }

        /*
         * Make sure a timestamp exists once
         * consent has been provided.
         */
        if (
            !application.consentedAt
        ) {
            await prisma.membershipApplication.update({
                where: {
                    id:
                        application.id,
                },

                data: {
                    consentedAt:
                        new Date(),
                },
            });
        }

        /*
         * =====================================================
         * PAYMENT AMOUNT
         * =====================================================
         */

        const fees = applicationFees(application);
        const amount = fees.minor;

        /*
         * Free categories should not reach Paystack.
         */
        if (amount <= 0) {
            return NextResponse.json(
                {
                    ok: false,
                    error:
                        "This membership category does not require online payment.",
                },
                {
                    status: 400,
                },
            );
        }

        const secretKey =
            process.env
                .PAYSTACK_SECRET_KEY;

        if (!secretKey) {
            console.error(
                "PAYSTACK_SECRET_KEY is missing",
            );

            return NextResponse.json(
                {
                    ok: false,
                    error:
                        "Payment service is not configured.",
                },
                {
                    status: 500,
                },
            );
        }

        const appUrl =
            process.env
                .NEXT_PUBLIC_APP_URL;

        if (!appUrl) {
            console.error(
                "NEXT_PUBLIC_APP_URL is missing",
            );

            return NextResponse.json(
                {
                    ok: false,
                    error:
                        "Application URL is not configured.",
                },
                {
                    status: 500,
                },
            );
        }

        /*
         * =====================================================
         * INITIALIZE PAYSTACK
         * =====================================================
         */

        const reference = `AHPK-${randomUUID()}`;
        const reserved = await prisma.$transaction(async tx => {
            await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(620261203)`;
            return tx.membershipApplication.updateMany({where:{id:application.id,archivedAt:null,reviewStatus:"APPROVED",paymentStatus:{not:"PAID"},paymentReference:null},data:{paymentReference:reference,paymentStatus:"PENDING",quotedRegistrationFee:fees.registration,quotedAnnualFee:fees.annual}});
        });
        if (!reserved.count) return NextResponse.json({ok:false,error:"An existing checkout or archived application prevents starting a new payment. Contact AHPK to reconcile the previous checkout."},{status:409});
        const res =
            await fetch(
                "https://api.paystack.co/transaction/initialize",
                {
                    method:
                        "POST",

                    headers: {
                        Authorization:
                            `Bearer ${secretKey}`,

                        "Content-Type":
                            "application/json",
                    },

                    body:
                        JSON.stringify({
                            email:
                                application.email,

                            amount,
                            reference,

                            currency:
                                "KES",

                            callback_url:
                                `${appUrl}/apply/payment/callback`,

                            metadata: {
                                applicationId:
                                    application.id,

                                fullName:
                                    application.fullName,

                                category:
                                    application.category
                                        .name,

                                currentPosition:
                                    application.position,

                                currentEmployer:
                                    application.employer,

                                dataProtectionConsent:
                                    application.dataProtectionConsent,
                            },
                        }),
                },
            );

        const data =
            await res.json();

        if (
            !res.ok ||
            !data.status
        ) {
            return NextResponse.json(
                {
                    ok: false,
                    error:
                        data.message ||
                        "Failed to initialize payment",
                },
                {
                    status: 400,
                },
            );
        }

        /*
         * =====================================================
         * SAVE PAYMENT REFERENCE
         * =====================================================
         */

        if (data.data?.reference !== reference || !data.data?.authorization_url) throw new Error("Unexpected gateway reference");

        return NextResponse.json({
            ok: true,

            authorizationUrl:
                data.data
                    .authorization_url,

            reference:
                data.data
                    .reference,
        });
    } catch (error) {
        console.error(
            "PAYSTACK_INIT_ERROR",
            error,
        );

        return NextResponse.json(
            {
                ok: false,
                error:
                    "Failed to initialize payment",
            },
            {
                status: 500,
            },
        );
    }
}