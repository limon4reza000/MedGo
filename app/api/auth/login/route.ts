import { NextRequest, NextResponse } from "next/server";
import { SEED_USERS, SEED_CREDENTIALS, IAuthUser } from "@/lib/auth/rbac";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/sessionStore";
import { SESSION_COOKIE_NAME } from "@/lib/auth/guards";
import { normalizeTarget, verifyOtpCode } from "@/lib/auth/otpStore";
import { initialPharmacies } from "@/lib/mockDb";
import { getRepositories, PersistenceNotConfiguredError } from "@/lib/db/getRepositories";

/**
 * Phase 2 addition: authenticates against accounts created through the new
 * pharmacy/company/depot registration flow (lib/db repositories), which are
 * never part of SEED_USERS. Only reached when the identifier doesn't match
 * any seed account — it never changes the seed login path above it.
 */
async function tryRegisteredBusinessLogin(identifier: string, password: string | undefined) {
  if (!password) return null;
  let repos;
  try {
    repos = getRepositories();
  } catch (err) {
    if (err instanceof PersistenceNotConfiguredError) return null;
    throw err;
  }
  const user =
    (await repos.users.findByEmail(identifier.toLowerCase())) ||
    (await repos.users.findByPhone(identifier));
  if (!user || !user.isActive) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  return user;
}

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { identifier, password, otp } = body;

    const normalizedIdentifier = normalizeTarget(identifier || "", "phone");

    if (!normalizedIdentifier) {
      return NextResponse.json(
        { success: false, error: "Please enter your mobile number or corporate email." },
        { status: 400 }
      );
    }

    if (!password && !otp) {
      return NextResponse.json(
        { success: false, error: "Enter your password or request a verification code." },
        { status: 400 }
      );
    }

    // Identity is resolved exclusively against the real user directory —
    // there is no path that fabricates an account for an unrecognized
    // identifier or lets the client pick its own role (that was the login
    // route's role-escalation hole prior to this fix).
    const user = SEED_USERS.find(
      (u) =>
        u.phone.replace(/[\s-]/g, "").includes(normalizedIdentifier) ||
        u.email.toLowerCase() === normalizedIdentifier.toLowerCase()
    );

    if (!user) {
      const registeredUser = await tryRegisteredBusinessLogin(normalizedIdentifier, password);
      if (!registeredUser) {
        return NextResponse.json(
          { success: false, error: "Invalid credentials." },
          { status: 401 }
        );
      }

      const { token } = createSession(registeredUser.id);
      const response = NextResponse.json({
        success: true,
        message: `Signed in successfully as ${registeredUser.fullName} (${registeredUser.role})`,
        user: {
          id: registeredUser.id,
          email: registeredUser.email,
          phone: registeredUser.phone,
          fullName: registeredUser.fullName,
          role: registeredUser.role,
          pharmacyId: registeredUser.pharmacyId || undefined,
          companyId: registeredUser.companyId || undefined,
          depotId: registeredUser.depotManagedId || undefined,
          token,
        },
        token,
      });
      response.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
      });
      return response;
    }

    if (otp) {
      const otpResult = verifyOtpCode(normalizedIdentifier, otp);
      if (!otpResult.success) {
        return NextResponse.json(
          {
            success: false,
            error: otpResult.error || "Invalid verification code.",
            remainingAttempts: otpResult.remainingAttempts,
            isLocked: otpResult.isLocked,
          },
          { status: otpResult.isLocked ? 429 : 401 }
        );
      }
    } else {
      const storedHash = SEED_CREDENTIALS[user.id];
      if (!storedHash || !verifyPassword(password, storedHash)) {
        return NextResponse.json(
          { success: false, error: "Invalid credentials." },
          { status: 401 }
        );
      }
    }

    if (user.isVerified === false) {
      return NextResponse.json(
        {
          success: false,
          error: "This business account is not verified or has been suspended.",
          code: "BUSINESS_NOT_ACTIVE",
        },
        { status: 403 }
      );
    }

    const { token } = createSession(user.id);

    const authenticatedUser: IAuthUser = {
      ...user,
      token,
    };

    // Load pharmacy credit details for pharmacy roles
    const pharmacy = initialPharmacies.find((p) => p.id === (user.pharmacyId || "pharm-01")) || initialPharmacies[0];

    const response = NextResponse.json({
      success: true,
      message: `Signed in successfully as ${user.fullName} (${user.role})`,
      user: {
        ...authenticatedUser,
        creditLimit: pharmacy.creditLimit,
        creditBalance: pharmacy.creditLimit - pharmacy.currentBalance,
        outstandingBalance: pharmacy.currentBalance,
      },
      token,
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: "/",
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Authentication failed." },
      { status: 500 }
    );
  }
}
