import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signToken } from "@/lib/jwt";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") || "";
  const appUrl =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://ahpk.or.ke";

  const redirect = new URL("/apply", appUrl);

  if (!/^[a-f0-9]{64}$/.test(token)) {
    redirect.searchParams.set("resumeError", "invalid");
    return NextResponse.redirect(redirect);
  }
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const draft = await prisma.membershipApplication.findFirst({
    where: {
      resumeTokenHash: hash, resumeTokenExpiresAt: { gt: new Date() }, reviewStatus: "DRAFT",
    }, select: { id: true }
  });
  if (!draft) {
    redirect.searchParams.set("resumeError", "expired");
    return NextResponse.redirect(redirect);
  }
  const used = await prisma.membershipApplication.updateMany({
    where: {
      id: draft.id, resumeTokenHash: hash, reviewStatus: "DRAFT", resumeTokenExpiresAt: { gt: new Date() },
    }, data: { resumeTokenHash: null, resumeTokenExpiresAt: null }
  });
  if (used.count !== 1) {
    redirect.searchParams.set("resumeError", "expired");
    return NextResponse.redirect(redirect);
  }
  const response = NextResponse.redirect(redirect);
  response.cookies.set("ahpk_application_draft", signToken({ purpose: "APPLICATION_DRAFT", applicationId: draft.id }), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
