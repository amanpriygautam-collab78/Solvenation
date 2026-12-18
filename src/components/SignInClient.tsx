"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAppState } from "./AppStateProvider";

type SignInMethod = "email" | "phone";

export function SignInClient() {
  const router = useRouter();
  const { signInDemo, showToast } = useAppState();

  const [method, setMethod] = useState<SignInMethod>("email");
  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);

  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");

  const handleSendEmailLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    setError("");
    setEmailSent(true);
    showToast("Demo only — simulated sign-in link ready below.");
  };

  const handleCompleteEmailSignIn = () => {
    const acc = signInDemo({ email: email.trim() });
    showToast(`Signed in as ${acc.name} (demo).`);
    router.push("/account");
  };

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      setError("Please enter a 10-digit phone number.");
      return;
    }
    setError("");
    setOtpSent(true);
    showToast("Demo only — use code 123456 to continue.");
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.trim().length < 4) {
      setError("Enter the 6-digit demo code (123456).");
      return;
    }
    setError("");
    const acc = signInDemo({ phone: phone.trim() });
    showToast(`Signed in as ${acc.name} (demo).`);
    router.push("/account");
  };

  return (
    <section className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <div className="rounded-[16px] border border-border bg-surface p-6 sm:p-8">
        <span className="inline-flex rounded-full bg-sticker-marigold px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-on-sticker">
          Demo only &middot; No real login
        </span>

        <h1 className="mt-4 font-serif text-3xl font-normal tracking-tight text-text">
          Sign in to Solvenation
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-2">
          Simulated passwordless sign-in. Nothing is sent over email or SMS —
          signing in activates your browser demo account and updates the Dev
          role switcher.
        </p>

        {/* Method tabs */}
        <div
          role="tablist"
          aria-label="Sign-in method"
          className="mt-6 grid grid-cols-2 gap-1 rounded-full border border-border bg-sunken p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={method === "email"}
            onClick={() => {
              setMethod("email");
              setError("");
            }}
            className={[
              "rounded-full py-2 text-sm font-semibold cursor-pointer",
              method === "email"
                ? "border border-border bg-surface text-text"
                : "text-text-2 hover:text-text",
            ].join(" ")}
          >
            Email link
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={method === "phone"}
            onClick={() => {
              setMethod("phone");
              setError("");
            }}
            className={[
              "rounded-full py-2 text-sm font-semibold cursor-pointer",
              method === "phone"
                ? "border border-border bg-surface text-text"
                : "text-text-2 hover:text-text",
            ].join(" ")}
          >
            Phone OTP
          </button>
        </div>

        {/* EMAIL LINK FLOW */}
        {method === "email" && (
          <div className="mt-6">
            {!emailSent ? (
              <form onSubmit={handleSendEmailLink} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="signin-email"
                    className="block text-sm font-semibold text-text"
                  >
                    Email address
                  </label>
                  <input
                    id="signin-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError("");
                    }}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-text-2">
                    Your email stays private and is never shown on your public
                    profile.
                  </p>
                  {error && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {error}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-5 py-3 text-base font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Send demo sign-in link
                </button>
              </form>
            ) : (
              <div className="space-y-4 rounded-xl border border-primary bg-primary-tint p-4">
                <p className="text-sm font-semibold text-primary">
                  Simulated inbox preview
                </p>
                <p className="text-sm leading-relaxed text-text">
                  In production, a one-time link would be sent to{" "}
                  <strong>{email}</strong>. Click below to finish signing in to
                  the demo.
                </p>
                <button
                  type="button"
                  onClick={handleCompleteEmailSignIn}
                  className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Open demo link &amp; sign in
                </button>
                <button
                  type="button"
                  onClick={() => setEmailSent(false)}
                  className="w-full text-center text-xs font-medium text-text-2 underline underline-offset-4 hover:text-text cursor-pointer"
                >
                  Use a different email
                </button>
              </div>
            )}
          </div>
        )}

        {/* PHONE OTP FLOW */}
        {method === "phone" && (
          <div className="mt-6">
            {!otpSent ? (
              <form onSubmit={handleSendOtp} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="signin-phone"
                    className="block text-sm font-semibold text-text"
                  >
                    Mobile number
                  </label>
                  <input
                    id="signin-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setError("");
                    }}
                    placeholder="+91 98200 00000"
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-base text-text placeholder:text-text-2 focus:border-primary focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-text-2">
                    Your phone number stays private and is never shown publicly.
                  </p>
                  {error && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {error}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-5 py-3 text-base font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Send demo OTP
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
                <div className="rounded-xl border border-border bg-bg p-3 text-xs text-text-2">
                  Demo OTP for <strong className="text-text">{phone}</strong>:{" "}
                  <strong className="text-primary">123456</strong> (any 4–6
                  digits work).
                </div>

                <div>
                  <label
                    htmlFor="signin-otp"
                    className="block text-sm font-semibold text-text"
                  >
                    Enter 6-digit code
                  </label>
                  <input
                    id="signin-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => {
                      setOtp(e.target.value);
                      setError("");
                    }}
                    placeholder="123456"
                    className="mt-1.5 w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-center font-serif text-xl tracking-[0.35em] text-text focus:border-primary focus:outline-none"
                  />
                  {error && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-money">
                      {error}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="btn-chunky w-full rounded-full border border-primary-hover bg-primary px-5 py-3 text-base font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Verify &amp; sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp("");
                  }}
                  className="w-full text-center text-xs font-medium text-text-2 underline underline-offset-4 hover:text-text cursor-pointer"
                >
                  Change phone number
                </button>
              </form>
            )}
          </div>
        )}

        <p className="mt-6 border-t border-border pt-4 text-center text-sm text-text-2">
          New here?{" "}
          <Link
            href="/join"
            className="font-semibold text-primary underline decoration-border-strong underline-offset-4 hover:text-primary-hover"
          >
            Join Solvenation
          </Link>
        </p>
      </div>
    </section>
  );
}
