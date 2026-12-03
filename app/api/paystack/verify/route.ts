import { NextResponse } from "next/server";
import { activateMembership, verifyJoiningPayment } from "@/app/apply/activate-membership";
export async function GET(req: Request) {
    const reference = new URL(req.url).searchParams.get("reference");
    if (!reference) return NextResponse.json({ok:false,error:"Missing payment reference"},{status:400});
    try {
        const payment = await verifyJoiningPayment(reference);
        if (!payment.metadata?.applicationId) return NextResponse.json({ok:false,error:"Application reference missing"},{status:400});
        const result = await activateMembership(payment.metadata.applicationId,payment);
        return NextResponse.json({ok:true,paymentStatus:"PAID",membershipStatus:result.state === "review" ? "PENDING" : "APPROVED",reference});
    } catch (error) {
        console.error("PAYSTACK_VERIFY_ERROR",error);
        return NextResponse.json({ok:false,error:"Unable to complete payment verification. Contact AHPK Secretariat if charged."},{status:400});
    }
}
