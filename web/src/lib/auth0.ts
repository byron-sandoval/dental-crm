import "server-only";
import { Auth0Client } from "@auth0/nextjs-auth0/server";
import { NextResponse } from "next/server";

export const auth0 = new Auth0Client({
  async onCallback(error, context) {
    const base = new URL(process.env.APP_BASE_URL!);
    if (error) {
      const page = new URL("/error", base);
      if (error.code === "invalid_state" || error.code === "missing_state") {
        page.searchParams.set("error", "invalid_state");
      }
      return NextResponse.redirect(page, {
        headers: {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }
    const target = new URL(context.returnTo || "/", base);
    return NextResponse.redirect(target.origin === base.origin ? target : base);
  },
  authorizationParameters: {
    audience: process.env.AUTH0_AUDIENCE,
    scope: [
      "create:users assign:roles update:users update:users-status",
      "create:services update:services delete:services",
      "create:dentists update:dentists delete:dentists",
      "create:dentist-services delete:dentist-services",
      "create:clinic-hours update:clinic-hours delete:clinic-hours",
      "read:dentist-hours read:all-dentist-hours create:dentist-hours update:dentist-hours delete:dentist-hours",
      "openid profile email read:profile read:clinic update:clinic read:dashboard",
      "read:appointments read:all-appointments create:appointments update:appointments cancel:appointments reschedule:appointments",
      "read:patients read:all-patients read:dentists read:services read:dentist-services",
      "create:patients update:patients delete:patients",
      "read:clinic-hours read:schedule-exceptions read:dentist-blocks read:all-dentist-blocks",
      "create:schedule-exceptions update:schedule-exceptions delete:schedule-exceptions",
      "create:dentist-blocks update:dentist-blocks delete:dentist-blocks",
      "read:users read:conversations update:conversations close:conversations send:messages read:ai update:ai",
    ].join(" "),
  },
  enableAccessTokenEndpoint: false,
});
