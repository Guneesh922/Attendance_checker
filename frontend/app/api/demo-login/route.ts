import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";

// Shared reviewer login for the sample-data demo workspace.
// Credentials come from env only: REVIEWER_USERNAME (default "reviewer") and
// REVIEWER_PASSWORD_SHA256 (hex sha256 of the password). Nothing is stored in the repo.
const sha256 = (s: string) => createHash("sha256").update(s).digest();

export async function POST(req: NextRequest) {
  const expectedHash = process.env.REVIEWER_PASSWORD_SHA256?.trim().toLowerCase();
  if (!expectedHash || !/^[0-9a-f]{64}$/.test(expectedHash)) {
    return NextResponse.json({ error: "Demo login is not enabled." }, { status: 503 });
  }

  let username = "";
  let password = "";
  try {
    const body = await req.json();
    username = typeof body?.username === "string" ? body.username : "";
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Hash both sides first so timingSafeEqual always gets equal-length buffers
  const userOk = timingSafeEqual(
    sha256(username.trim()),
    sha256(process.env.REVIEWER_USERNAME || "reviewer")
  );
  const passOk = timingSafeEqual(sha256(password), Buffer.from(expectedHash, "hex"));

  if (!(userOk && passOk)) {
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set("markit_demo", "1", {
    path: "/",
    sameSite: "lax",
    httpOnly: false, // read by the client to switch to the in-browser sample backend
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 8,
  });
  return res;
}
