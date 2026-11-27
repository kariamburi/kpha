import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mail";
import { applicationResumeEmailHtml } from "@/lib/application-resume-email";

export const runtime = "nodejs";

const generic = {
  ok: true,
  message: "If a saved draft exists for this email address, a secure continuation link will be sent.",
};

function getApplicationOrigin(): string {
  const configured = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!configured) {
    throw new Error("APP_URL or NEXT_PUBLIC_APP_URL must be configured for resume links.");
  }
  const url = new URL(configured);
  if (!(["https:", "http:"].includes(url.protocol))) {
    throw new Error("Application URL must use HTTP or HTTPS.");
  }
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Production application URL must use HTTPS.");
  }
  return url.origin;
}

export async function POST(request: Request) {
  try {
    const { email } = await request.json();
    const address = String(email ?? "").trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
    }

    const application = await prisma.membershipApplication.findFirst({
      where: { email: { equals: address, mode: "insensitive" }, reviewStatus: "DRAFT" },
      orderBy: { updatedAt: "desc" },
      select: { id: true, resumeRequestedAt: true },
    });
    if (!application) return NextResponse.json(generic);
    if (application.resumeRequestedAt && Date.now() - application.resumeRequestedAt.getTime() < 120_000) {
      return NextResponse.json(generic);
    }

    // Check the public origin before changing the saved token.
    const origin = getApplicationOrigin();
    const raw = crypto.randomBytes(32).toString("hex");
    const hash = crypto.createHash("sha256").update(raw).digest("hex");

    await prisma.membershipApplication.update({
      where: { id: application.id },
      data: {
        resumeTokenHash: hash,
        resumeTokenExpiresAt: new Date(Date.now() + 15 * 60_000),
        resumeRequestedAt: new Date(),
      },
    });

    const url = new URL("/api/applications/resume/verify", origin);
    url.searchParams.set("token", raw);

    await sendMail({
      to: address,
      subject: "Continue your AHPK membership application",
      html: applicationResumeEmailHtml({ resumeUrl: url.toString() }),
    });
    return NextResponse.json(generic);
  } catch (error) {
    console.error("APPLICATION_RESUME_REQUEST_ERROR", error);
    return NextResponse.json({ ok: false, error: "Unable to send the link right now. Please try again later." }, { status: 500 });
  }
}
