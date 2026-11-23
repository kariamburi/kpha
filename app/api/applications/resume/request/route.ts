import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mail";

export const runtime = "nodejs";
const generic = { ok: true, message: "If a saved draft exists for this email address, a secure continuation link will be sent." };
export async function POST(request: Request) {
  try {
    const { email } = await request.json();
    const address = String(email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
    const application = await prisma.membershipApplication.findFirst({
      where: { email: { equals: address, mode: "insensitive" }, reviewStatus: "DRAFT" },
      orderBy: { updatedAt: "desc" },
      select: { id: true, resumeRequestedAt: true },
    });
    if (!application) return NextResponse.json(generic);
    if (application.resumeRequestedAt && Date.now() - application.resumeRequestedAt.getTime() < 120_000)
      return NextResponse.json(generic);
    const raw = crypto.randomBytes(32).toString("hex");
    const hash = crypto.createHash("sha256").update(raw).digest("hex");
    await prisma.membershipApplication.update({ where: { id: application.id }, data: {
      resumeTokenHash: hash, resumeTokenExpiresAt: new Date(Date.now() + 15 * 60_000), resumeRequestedAt: new Date(),
    }});
    const origin = new URL(request.url).origin;
    const url = `${origin}/api/applications/resume/verify?token=${raw}`;
    await sendMail({ to: address, subject: "Continue your AHPK membership application", html:
      `<p>Use this secure link to continue your saved AHPK application:</p><p><a href="${url}">Continue application</a></p><p>The link expires in 15 minutes and can be used once. If you did not request it, ignore this email.</p>` });
    return NextResponse.json(generic);
  } catch (error) {
    console.error("APPLICATION_RESUME_REQUEST_ERROR", error);
    return NextResponse.json({ ok: false, error: "Unable to send the link right now. Please try again later." }, { status: 500 });
  }
}
