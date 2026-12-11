import { useState } from "react";
import { api } from "./api.js";

export default function Account({ user, onUserUpdate, onBack }) {
  const [form, setForm] = useState({ username: user.username, email: user.email || "", current_password: "", new_password: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const set = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));

  async function save(event) {
    event.preventDefault();
    setError(""); setMessage("");
    const body = { username: form.username, email: form.email };
    if (form.new_password) {
      body.current_password = form.current_password;
      body.new_password = form.new_password;
    }
    try {
      const updated = await api("/auth/me/", { method: "PATCH", body });
      onUserUpdate(updated);
      setForm((value) => ({ ...value, username: updated.username, email: updated.email || "", current_password: "", new_password: "" }));
      setMessage("Account updated successfully.");
    } catch (err) { setError(err.message); }
  }

  return (
    <section className="mx-auto max-w-2xl">
      <button className="mb-4 text-sm text-teal-700 underline" onClick={onBack}>Back to projects</button>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-600 text-lg font-bold text-white">{user.username.slice(0, 1).toUpperCase()}</span>
          <div>
            <h2 className="text-xl font-extrabold">My account</h2>
            <span className="text-sm capitalize text-slate-600">{user.is_admin ? "Admin" : "Employee"} account</span>
          </div>
        </div>
        <form onSubmit={save} className="space-y-4">
          <label className="block text-sm font-semibold">Username<input className="input mt-1" value={form.username} onChange={set("username")} required /></label>
          <label className="block text-sm font-semibold">Email<input className="input mt-1" type="email" value={form.email} onChange={set("email")} /></label>
          <div className="border-t border-slate-200 pt-4">
            <h3 className="font-bold">Change password</h3>
            <p className="mb-3 mt-1 text-xs text-slate-600">Your current password is needed to set a new one.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Current password<input className="input mt-1" type="password" autoComplete="current-password" value={form.current_password} onChange={set("current_password")} /></label>
              <label className="text-sm font-semibold">New password<input className="input mt-1" type="password" autoComplete="new-password" minLength={6} value={form.new_password} onChange={set("new_password")} /></label>
            </div>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {message && <p className="text-sm text-teal-700">{message}</p>}
          <button className="btn btn-primary">Save account</button>
        </form>
      </div>
    </section>
  );
}
