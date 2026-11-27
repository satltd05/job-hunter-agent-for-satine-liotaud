import { NextResponse } from "next/server";
import { z } from "zod";
import { checkPassword, createSessionToken, isPasswordProtected, SESSION_COOKIE, SESSION_TTL_DAYS } from "@/lib/auth";
import { fail, HttpError, readJson } from "@/lib/http";

const schema = z.object({ password: z.string().min(1).max(200) });

export async function POST(req: Request) {
  try {
    if (!isPasswordProtected()) throw new HttpError(400, "APP_PASSWORD is not set on the server.");
    const { password } = await readJson(req, schema);
    if (!(await checkPassword(password))) {
      await new Promise((r) => setTimeout(r, 600)); // slow down guessing
      throw new HttpError(401, "Wrong password");
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, await createSessionToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_DAYS * 24 * 3600,
    });
    return res;
  } catch (err) {
    return fail(err);
  }
}
