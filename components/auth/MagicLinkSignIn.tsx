"use client";

import { useState, type SyntheticEvent } from "react";
import { authClient } from "@/lib/auth/client";

const DEFAULT_ERROR = "We couldn't send the sign-in link. Please try again.";

export default function MagicLinkSignIn() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setStatus("loading");
    setMessage("");
    try {
      const { error } = await authClient.signIn.magicLink({
        email: trimmed,
        callbackURL: "/auth/complete",
      });
      if (error) {
        setStatus("error");
        setMessage(error.message ?? DEFAULT_ERROR);
        return;
      }
      setStatus("success");
      setMessage(`We've sent a sign-in link to ${trimmed}. Check your inbox.`);
    } catch (cause) {
      setStatus("error");
      setMessage(cause instanceof Error ? cause.message : DEFAULT_ERROR);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-4">
      <div>
        <label
          htmlFor="magic-link-email"
          className="block text-sm font-medium text-slate-700"
        >
          Email
        </label>
        <input
          id="magic-link-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      <button
        type="submit"
        disabled={status === "loading"}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "loading" ? "Sending…" : "Send Magic Link"}
      </button>

      {status === "success" ? (
        <p role="status" className="text-sm text-emerald-600">
          {message}
        </p>
      ) : null}
      {status === "error" ? (
        <p role="alert" className="text-sm text-red-600">
          {message}
        </p>
      ) : null}
    </form>
  );
}