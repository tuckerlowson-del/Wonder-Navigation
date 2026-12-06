import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { GROK_PROVIDERS, authClient, signIn } from "@/lib/auth/client";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/login")({ component: Login });

type EmailAuth = {
  signIn: { email: (input: { email: string; password: string; callbackURL?: string }) => Promise<{ error: { message?: string } | null }> };
  signUp: { email: (input: { email: string; password: string; name: string; callbackURL?: string }) => Promise<{ error: { message?: string } | null }> };
};

function Login() {
  const { user, isPending } = useCurrentUserState();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!email.includes("@") || password.length < 8) {
      setError("Use a real email and at least 8 characters.");
      return;
    }
    setBusy(true);
    const client = authClient as unknown as EmailAuth;
    const result = mode === "up"
      ? await client.signUp.email({ email, password, name: name || email.split("@")[0], callbackURL: "/" })
      : await client.signIn.email({ email, password, callbackURL: "/" });
    setBusy(false);
    if (result.error) setError(result.error.message || "Sign-in failed.");
    else window.location.href = "/";
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 text-fg">
      <div className="w-full max-w-sm">
        <p className="font-display text-5xl leading-none">MERIDIAN</p>
        <h1 className="mt-2 text-lg">Account</h1>
        {isPending ? <div className="mt-6 h-24 animate-pulse rounded-3xl bg-surface" /> : null}
        {!isPending && user ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-muted">You are signed in{user.displayName ? ` as ${user.displayName}` : ""}.</p>
            <UserButton />
            <Link to="/" className="inline-flex h-11 items-center rounded-2xl bg-primary px-4 text-primary-fg">Back to the map</Link>
          </div>
        ) : null}
        {!isPending && !user ? (
          <div className="mt-6 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={`h-11 rounded-2xl ${mode === "in" ? "bg-primary text-primary-fg" : "bg-surface"}`} onClick={() => setMode("in")}>Sign in</button>
              <button type="button" className={`h-11 rounded-2xl ${mode === "up" ? "bg-primary text-primary-fg" : "bg-surface"}`} onClick={() => setMode("up")}>Create account</button>
            </div>
            <form onSubmit={(event) => void submit(event)} className="space-y-2">
              {mode === "up" ? <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="h-11 w-full rounded-2xl bg-surface px-3 ring-1 ring-line" /> : null}
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="Email" className="h-11 w-full rounded-2xl bg-surface px-3 ring-1 ring-line" />
              <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder="Password" className="h-11 w-full rounded-2xl bg-surface px-3 ring-1 ring-line" />
              {error ? <p className="text-sm text-danger">{error}</p> : null}
              <button type="submit" disabled={busy} className="h-11 w-full rounded-2xl bg-primary text-primary-fg">{busy ? "Working…" : mode === "up" ? "Create account" : "Sign in"}</button>
            </form>
            {GROK_PROVIDERS.map((provider) => (
              <button key={provider.providerId} type="button" className="h-11 w-full rounded-2xl bg-surface ring-1 ring-line" onClick={() => void signIn(provider.providerId, { callbackURL: "/" })}>
                Continue with {provider.label}
              </button>
            ))}
            <Link to="/" className="block text-center text-sm text-muted">Back to the map</Link>
          </div>
        ) : null}
      </div>
    </main>
  );
}
