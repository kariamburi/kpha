import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { activateMembership, verifyJoiningPayment } from "@/app/apply/activate-membership";
export const runtime = "nodejs";
export async function POST(req: Request) {
    const key = process.env.PAYSTACK_SECRET_KEY;
    const raw = await req.text();
    const signature = req.headers.get("x-paystack-signature") || "";
    if (!key || !/^[a-f0-9]{128}$/i.test(signature)) return new NextResponse(null,{status:401});
    const expected = createHmac("sha512",key).update(raw).digest();
    if (!timingSafeEqual(expected,Buffer.from(signature,"hex"))) return new NextResponse(null,{status:401});
    try {
        const event = JSON.parse(raw);
        if (event.event !== "charge.success" || !event.data?.metadata?.applicationId) return NextResponse.json({ok:true});
        const payment = await verifyJoiningPayment(event.data.reference);
        if (!payment.metadata?.applicationId) throw new Error("Missing application ID");
        await activateMembership(payment.metadata.applicationId,payment);
        return NextResponse.json({ok:true});
    } catch(error) { console.error("JOINING_WEBHOOK_ERROR",error); return new NextResponse(null,{status:500}); }
}
