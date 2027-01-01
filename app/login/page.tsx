"use client";
import { useRouter } from "next/navigation";
import { Logo } from "../../components/common";
import { api } from "../../lib/client";
import { toast } from "sonner";
import { useState, useEffect } from "react";
export default function Login() {
  const router = useRouter();
  const [signup, set] = useState(false),
    [busy, lock] = useState(false),
    [step, challenge] = useState<{ challenge?: string; qr?: string }>({});
  useEffect(() => set(location.search.includes("trial")), []);
  const [recover, setRecover] = useState(false);
  const email = recover || step.challenge === "email";
  return (
    <main className="center">
      <form
        className="card stack max-w-md w-full"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const credentials = Object.fromEntries(new FormData(form));
          lock(true);
          try {
            const result = await api(
              recover
                ? step.challenge
                  ? "reset"
                  : "recover"
                : signup
                  ? "register"
                  : "login",
              credentials,
            );
            if (result.challenge) {
              challenge(result);
              return;
            }
            if (result.reset) {
              form.reset();
              setRecover(false);
              challenge({});
              toast.success("Password updated. Sign in again.");
              return;
            }
            router.push(
              new URLSearchParams(location.search).has("platform")
                ? "/dashboard?platform"
                : "/dashboard",
            );
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            lock(false);
          }
        }}
      >
        <Logo />
        <h2>
          {recover
            ? "Reset password"
            : step.challenge
              ? email
                ? "Verify email"
                : "Two-step sign-in"
              : signup
                ? "Start your free trial"
                : "Restaurant login"}
        </h2>
        <input
          required
          name="email"
          type="email"
          autoComplete="username"
          readOnly={!!step.challenge}
          placeholder="Email"
        />
        {(!recover || step.challenge) && (
          <input
            key={recover ? "new" : "password"}
            hidden={!recover && !!step.challenge}
            name="password"
            type="password"
            autoComplete={
              signup || recover ? "new-password" : "current-password"
            }
            placeholder={recover ? "New password (12+ characters)" : "Password"}
            required
            minLength={recover ? 12 : 10}
          />
        )}
        {step.challenge && (
          <>
            {step.qr && (
              <>
                <p>
                  Scan once with your authenticator app and save the account.
                  Keep this QR private.
                </p>
                <img
                  src={step.qr}
                  alt="Private authenticator setup code"
                  className="mx-auto w-52"
                />
              </>
            )}
            <p>
              {recover
                ? "If your account is eligible, enter the eight-digit code sent to your email. It expires in 10 minutes."
                : email
                  ? "Enter the eight-digit code sent to your email."
                  : "Enter the six-digit code from your authenticator app."}
            </p>
            <input
              key={step.challenge}
              name="code"
              aria-label="Verification code"
              autoComplete="one-time-code"
              inputMode="numeric"
              required
              pattern={email ? "[0-9]{8}" : "[0-9]{6}"}
            />
          </>
        )}
        <button disabled={busy} className="btn primary">
          {busy
            ? "Please wait…"
            : recover
              ? step.challenge
                ? "Update password"
                : "Send recovery code"
              : step.challenge
                ? "Verify"
                : signup
                  ? "Register"
                  : "Sign in"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (recover) {
              setRecover(false);
              challenge({});
            } else if (step.challenge) challenge({});
            else set(!signup);
          }}
        >
          {recover || step.challenge
            ? "Back"
            : signup
              ? "Already registered? Sign in"
              : "Create an account"}
        </button>
        {!signup && !step.challenge && !recover && (
          <button
            disabled={busy}
            type="button"
            onClick={() => setRecover(true)}
          >
            Forgot password?
          </button>
        )}
      </form>
    </main>
  );
}
