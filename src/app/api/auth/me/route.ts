import { NextResponse } from "next/server";
import { getCurrentAuthProfile } from "@/lib/auth";

export async function GET() {
  const ctx = await getCurrentAuthProfile();
  if (!ctx) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  return NextResponse.json({ user: ctx.profile });
}
