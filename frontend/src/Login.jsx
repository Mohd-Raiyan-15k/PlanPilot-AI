import { useState } from "react";
import { api, auth } from "./api.js";

export default function Login({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      if (mode === "register")
        await api("/auth/register/", { method: "POST", body: f });
      const t = await api("/auth/login/", {
        method: "POST",
        body: { email: f.email.trim(), password: f.password },
      });
      auth.set(t.access);
      onLogin(await api("/auth/me/"));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 py-10 sm:px-6">
      <form
        onSubmit={submit}
        className="flex min-h-[520px] w-full max-w-md flex-col justify-center rounded-2xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-10"
      >
        <div className="mb-7 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-600/20">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-6 w-6"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 16.5 19.5 4l-4.2 16-3.6-6.2L4 16.5Z"
              />
              <path strokeLinecap="round" d="m11.7 13.8 4.1-4.1" />
            </svg>
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
              PlanPilot AI
            </p>
            <p className="text-xs text-slate-500">Your work, in motion</p>
          </div>
        </div>

        <div className="mb-6">
          <h1 className="text-3xl font-extrabold tracking-tight">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {mode === "login"
              ? "Log in to pick up where your team left off."
              : "Set up your account and start planning together."}
          </p>
        </div>

        <div className="space-y-4">
          {mode === "register" && (
            <label className="block text-sm font-semibold">
              Username
              <input
                className="input mt-1.5 py-3"
                autoComplete="username"
                placeholder="Choose a username"
                value={f.username}
                onChange={set("username")}
                required
              />
            </label>
          )}
          <label className="block text-sm font-semibold">
            Email address
            <input
              className="input mt-1.5 py-3"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={f.email}
              onChange={set("email")}
              required
            />
          </label>
          <label className="block text-sm font-semibold">
            Password
            <span className="relative mt-1.5 block">
              <input
                className="input py-3 pr-16"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                placeholder={
                  mode === "login"
                    ? "Enter your password"
                    : "At least 6 characters"
                }
                value={f.password}
                onChange={set("password")}
                minLength={mode === "register" ? 6 : undefined}
                required
              />
              <button
                type="button"
                className="absolute inset-y-0 right-3 text-xs font-semibold text-teal-700 hover:text-teal-800"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </span>
          </label>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        <button className="btn btn-primary mt-6 w-full py-3 text-base">
          {mode === "login" ? "Log in" : "Create account"}
        </button>
        <p className="mt-6 text-center text-sm text-slate-600">
          {mode === "login" ? "New to PlanPilot?" : "Already have an account?"}{" "}
          <button
            type="button"
            className="font-semibold text-teal-700 hover:text-teal-800 hover:underline"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {mode === "login" ? "Create an account" : "Log in"}
          </button>
        </p>
        <p className="mt-8 text-center text-xs text-slate-500">
          PlanPilot AI | Plan clearly. Move forward.
        </p>
      </form>
    </div>
  );
}
