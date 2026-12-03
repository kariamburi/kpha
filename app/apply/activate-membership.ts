import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mail";
import { applicationFees } from "./membership-fees";
import { missingApplicationRequirements, normalizeIdentity } from "./application-validation";

type VerifiedPayment = { reference: string; amount: number; currency: string; status: string; metadata?: { applicationId?: string }; paid_at?: string };
export async function verifyJoiningPayment(reference: string): Promise<VerifiedPayment> {
    const key = process.env.PAYSTACK_SECRET_KEY;
    if (!key || !reference) throw new Error("Payment verification unavailable.");
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    const body = await response.json();
    if (!response.ok || !body.status || body.data?.status !== "success" || body.data.reference !== reference || body.data.currency !== "KES") throw new Error("Payment could not be verified.");
    return body.data;
}

const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const money = (n: number) => `KSh ${n.toLocaleString("en-KE", {maximumFractionDigits: 2})}`;
const dateLabel = (d: Date) => d.toLocaleDateString("en-KE", {timeZone:"Africa/Nairobi", day:"numeric",month:"long",year:"numeric"});

// Only call with a server-verified gateway response, or an authenticated admin recovery action.
export async function activateMembership(applicationId: string, verified?: VerifiedPayment) {
    // PostgreSQL transaction-scoped lock serializes joining activations across processes.
    const result = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(620261203)`;
        const a = await tx.membershipApplication.findUnique({where:{id:applicationId},include:{category:true}});
        if (!a?.category || !a.categoryId) throw new Error("Application or category not found.");
        if (a.reviewStatus !== "APPROVED" || a.status === "REJECTED") throw new Error("Application is not approved for payment.");
        const fees = applicationFees(a);
        const reference = a.paymentReference;
        if (verified) {
            if (!reference || verified.reference !== reference || verified.metadata?.applicationId !== a.id || verified.currency !== "KES" || verified.status !== "success" || fees.minor <= 0 || verified.amount !== fees.minor) throw new Error("Payment does not match the approved application.");
        } else if (a.paymentStatus !== "PAID") throw new Error("Payment must be confirmed first.");
        if (!reference) throw new Error("Payment reference is missing. Reconcile payment before activation.");
        if (a.archivedAt && a.status !== "APPROVED") throw new Error("Application is archived. Restore before activation.");
        if (a.status === "APPROVED") return {state:"active" as const, memberNumber:null, emailSent:null};
        // Preserve verified payment even if the application needs administrative reconciliation.
        await tx.membershipApplication.update({where:{id:a.id},data:{paymentStatus:"PAID"}});
        const missing = missingApplicationRequirements(a);
        if (missing.length) return {state:"review" as const, reason:"Application requirements incomplete", memberNumber:null, emailSent:null};
        const email = a.email!.trim().toLowerCase();
        const existing = await tx.member.findFirst({where:{OR:[{email:{equals:email,mode:"insensitive"}}, ...(a.userId ? [{userId:a.userId}] : [])]}});
        const identity = normalizeIdentity(a.idNumber);
        const approvedIdentities = await tx.membershipApplication.findMany({where:{status:"APPROVED",idNumber:{not:null}},select:{idNumber:true}});
        const duplicateIdentity = approvedIdentities.some(x => normalizeIdentity(x.idNumber) === identity);
        const existingPayment = await tx.payment.findFirst({where:{reference}});
        if (existing || duplicateIdentity || existingPayment) return {state:"review" as const,reason:"Existing member, identity or payment reference requires reconciliation",memberNumber:null,emailSent:null};
        const paidAt = verified?.paid_at ? new Date(verified.paid_at) : new Date();
        if (!Number.isFinite(paidAt.getTime())) throw new Error("Invalid payment date.");
        const year = Number(new Intl.DateTimeFormat("en",{year:"numeric",timeZone:"Africa/Nairobi"}).format(paidAt));
        const start = new Date(`${year}-01-01T00:00:00+03:00`);
        const end = new Date(`${year}-12-31T23:59:59.999+03:00`);
        const lastMember = await tx.member.findFirst({where:{memberNumber:{startsWith:`AHPK-${year}-`}},orderBy:{memberNumber:"desc"},select:{memberNumber:true}});
        const lastCert = await tx.certificate.findFirst({where:{certificateNumber:{startsWith:`CERT-${year}-`}},orderBy:{certificateNumber:"desc"},select:{certificateNumber:true}});
        const next = (s?: string) => String((Number(s?.split("-").pop()) || 0)+1).padStart(5,"0");
        const member = await tx.member.create({data:{userId:a.userId,fullName:a.fullName,email,phone:a.phone,categoryId:a.categoryId,memberNumber:`AHPK-${year}-${next(lastMember?.memberNumber)}`,joinDate:paidAt,expiryDate:end,status:end >= new Date()?"ACTIVE":"EXPIRED",position:a.position,employer:a.employer}});
        await tx.memberEducation.create({data:{memberId:member.id,level:a.qualification,institution:a.institution}});
        await tx.memberWorkExperience.create({data:{memberId:member.id,company:a.employer,position:a.position,description:a.experience}});
        const cert = await tx.certificate.create({data:{memberId:member.id,certificateNumber:`CERT-${year}-${next(lastCert?.certificateNumber)}`,verificationCode:`AHPK-${randomUUID().replace(/-/g,"").toUpperCase()}`,issueDate:start,expiryDate:end}});
        await tx.payment.create({data:{memberId:member.id,amount:fees.total,method:fees.minor===0?"FREE":"PAYSTACK",reference,status:"PAID",paidAt}});
        await tx.membershipApplication.update({where:{id:a.id},data:{status:"APPROVED",consentedAt:a.consentedAt??new Date(),activatedMemberId:member.id}});
        await tx.auditLog.create({data:{action:"APPLICATION_APPROVED",entityType:"MembershipApplication",entityId:a.id,metadata:JSON.stringify({memberId:member.id,memberNumber:member.memberNumber,certificateId:cert.id,reference,amount:fees.total})}});
        return {state:"created" as const,memberNumber:member.memberNumber,emailSent:null};
    },{timeout:20000});
    if (result.state === "created" || result.state === "active") {
        const emailSent = await sendMembershipWelcome(applicationId).catch(error => { console.error("WELCOME_EMAIL_STATE_ERROR", applicationId, error); return false; });
        return {...result,emailSent};
    }
    return result;
}

// Claim the email attempt atomically. Failed sends release the claim for retry.
export async function sendMembershipWelcome(applicationId: string): Promise<boolean | null> {
    const a = await prisma.membershipApplication.findUnique({where:{id:applicationId},include:{category:true}});
    if (!a || a.archivedAt || a.status !== "APPROVED" || !a.activatedMemberId || !a.email) return null;
    if (a.welcomeEmailSentAt) return true;
    const member = await prisma.member.findUnique({where:{id:a.activatedMemberId}});
    if (!member || member.archivedAt || !member.email || member.email.toLowerCase() !== a.email.trim().toLowerCase()) return null;
    const claim = await prisma.membershipApplication.updateMany({where:{id:a.id,welcomeEmailSentAt:null,welcomeEmailClaimedAt:null},data:{welcomeEmailClaimedAt:new Date()}});
    if (!claim.count) return null;
    try {
        const base = (process.env.NEXT_PUBLIC_APP_URL || "https://ahpk.or.ke").replace(/\/$/,"");
        const fees = applicationFees(a);
        await sendMail({to:member.email,subject:"Congratulations! Welcome to AHPK – Membership Confirmed",html:`<div style="font-family:Arial,sans-serif;color:#111;line-height:1.6"><h2 style="color:#C1121F">Congratulations! Welcome to AHPK</h2><p>Dear ${esc(member.fullName)},</p><p>${fees.minor ? "We acknowledge receipt of your payment." : "Your application has been approved."} Your membership has been activated.${member.status === "EXPIRED" ? " The paid membership period has ended; please renew your membership." : ""}</p><p><strong>Membership number:</strong> ${esc(member.memberNumber)}<br><strong>Category:</strong> ${esc(a.category?.name)}<br>Registration fee: ${money(fees.registration)}<br>Annual membership fee: ${money(fees.annual)}<br><strong>Total paid: ${money(fees.total)}</strong><br>Payment reference: ${esc(a.paymentReference)}<br>Valid until: ${dateLabel(member.expiryDate)}</p><h3>Access your account</h3><p>Login email: ${esc(member.email)}<br>Use your registered ID/passport number and the one-time code sent to your email.</p><p><a style="background:#C1121F;color:white;padding:12px 20px;border-radius:8px;text-decoration:none" href="${esc(base)}/member/login">Log in to Member Portal</a></p><p>Open My Certificates to download your official membership certificate.</p><p>Kind regards,<br>AHPK Secretariat</p></div>`});
    } catch (error) {
        console.error("MEMBERSHIP_WELCOME_EMAIL_ERROR",applicationId,error);
        await prisma.membershipApplication.update({where:{id:a.id},data:{welcomeEmailClaimedAt:null}});
        return false;
    }
    await prisma.membershipApplication.update({where:{id:a.id},data:{welcomeEmailSentAt:new Date(),welcomeEmailClaimedAt:null}});
    return true;
}
