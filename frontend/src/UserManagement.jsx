import { useEffect, useState } from "react";
import { api } from "./api.js";

const emptyForm = { username: "", email: "", password: "", role: "employee" };

export default function UserManagement({ user, onBack }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [edits, setEdits] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = () => api("/users/").then(setUsers).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);
  const setNew = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }));
  const setEdit = (id, key, value) => setEdits((current) => ({ ...current, [id]: { ...current[id], [key]: value } }));

  async function create(event) {
    event.preventDefault(); setError(""); setMessage("");
    try {
      await api("/users/", { method: "POST", body: form });
      setForm(emptyForm); setMessage("Account created."); await load();
    } catch (err) { setError(err.message); }
  }

  async function save(id) {
    setError(""); setMessage("");
    const changes = edits[id] || {};
    const body = { username: changes.username, email: changes.email, role: changes.role };
    if (changes.password) body.password = changes.password;
    try {
      await api(`/users/${id}/`, { method: "PATCH", body });
      setEdits((current) => ({ ...current, [id]: { ...current[id], password: "" } }));
      setMessage("Account updated."); await load();
    } catch (err) { setError(err.message); }
  }

  async function remove(account) {
    const confirmed = window.confirm(`Delete ${account.username}'s account? Projects they own will transfer to you, assigned tasks will become unassigned, and their comments will remain marked as Former employee.`);
    if (!confirmed) return;
    setError(""); setMessage("");
    try {
      await api(`/users/${account.id}/`, { method: "DELETE" });
      setMessage(`${account.username} was deleted.`);
      await load();
    } catch (err) { setError(err.message); }
  }

  return (
    <section className="mx-auto max-w-5xl">
      <button className="mb-4 text-sm text-teal-700 underline" onClick={onBack}>Back to projects</button>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-2xl font-extrabold">User management</h2><p className="mt-1 text-sm text-slate-600">Manage employee accounts and reset passwords.</p></div>
        <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">{user.is_superuser ? "Superuser" : "Admin"}</span>
      </div>

      <form onSubmit={create} className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 font-bold">Add a user</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input className="input" placeholder="Username" value={form.username} onChange={setNew("username")} required />
          <input className="input" type="email" placeholder="Email" value={form.email} onChange={setNew("email")} required />
          <input className="input" type="password" placeholder="Temporary password" minLength={6} value={form.password} onChange={setNew("password")} required />
          <div className="flex gap-2">
            {user.is_superuser && <select className="input" value={form.role} onChange={setNew("role")} aria-label="User role"><option value="employee">Employee</option><option value="admin">Admin</option></select>}
            <button className="btn btn-primary whitespace-nowrap">Create account</button>
          </div>
        </div>
        {!user.is_superuser && <p className="mt-2 text-xs text-slate-600">New accounts are created as employees. Only a superuser can grant admin access.</p>}
      </form>

      {error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="mb-3 rounded-lg bg-teal-50 p-3 text-sm text-teal-800">{message}</p>}

      <div className="space-y-3">
        {users.map((account) => {
          const edit = edits[account.id] || {};
          const username = edit.username ?? account.username;
          const email = edit.email ?? account.email ?? "";
          const role = edit.role ?? account.role;
          return (
            <article key={account.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_150px_minmax(0,1fr)_auto] md:items-center">
              <label className="text-xs font-semibold text-slate-500">Username<input className="input mt-1" value={username} onChange={(e) => setEdit(account.id, "username", e.target.value)} /></label>
              <label className="text-xs font-semibold text-slate-500">Email<input className="input mt-1" type="email" value={email} onChange={(e) => setEdit(account.id, "email", e.target.value)} /></label>
              <label className="text-xs font-semibold text-slate-500">Role
                {user.is_superuser && !account.is_superuser ? <select className="input mt-1" value={role} onChange={(e) => setEdit(account.id, "role", e.target.value)}><option value="employee">Employee</option><option value="admin">Admin</option></select> : <span className="mt-1 block rounded-md bg-slate-100 px-3 py-2 text-sm capitalize text-slate-700">{account.is_superuser ? "Superuser" : account.role}</span>}
              </label>
              <label className="text-xs font-semibold text-slate-500">Set new password<input className="input mt-1" type="password" minLength={6} placeholder="Leave blank to keep" value={edit.password || ""} onChange={(e) => setEdit(account.id, "password", e.target.value)} /></label>
              <div className="flex gap-2">
                <button className="btn btn-ghost" onClick={() => save(account.id)}>Save</button>
                {account.role === "employee" && <button className="btn border border-red-200 bg-red-50 text-red-700 hover:bg-red-100" onClick={() => remove(account)}>Delete</button>}
              </div>
            </article>
          );
        })}
        {users.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">No users found.</p>}
      </div>
    </section>
  );
}
