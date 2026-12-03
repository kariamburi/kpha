import { NextResponse } from "next/server";

export async function POST() {
    return NextResponse.json({ ok: false, error: "Email continuation has been retired. Visit /apply to continue in the same browser or start a new application." }, { status: 410 });
}
