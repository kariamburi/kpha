import { cookies } from "next/headers";
import { signToken, verifyToken } from "@/lib/jwt";

const COOKIE = "ahpk_application_draft";
type DraftClaims = { purpose: "APPLICATION_DRAFT"; applicationId: string };

export async function currentDraftId(): Promise<string | null> {
  const jar = await cookies();
  const value = jar.get(COOKIE)?.value;
  if (!value) return null;
  const claims = verifyToken<DraftClaims>(value);
  return claims?.purpose === "APPLICATION_DRAFT" && typeof claims.applicationId === "string"
    ? claims.applicationId : null;
}

export async function setDraftSession(applicationId: string) {
  const jar = await cookies();
  jar.set(COOKIE, signToken({ purpose: "APPLICATION_DRAFT", applicationId }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/", maxAge: 7 * 24 * 60 * 60,
  });
}

export async function clearDraftSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}
