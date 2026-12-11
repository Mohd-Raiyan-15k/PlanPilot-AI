import { useEffect, useMemo, useState } from "react";
import { api } from "./api.js";
import Icon from "./Icon.jsx";

const COLORS = [
  "bg-teal-100 text-teal-800",
  "bg-sky-100 text-sky-800",
  "bg-violet-100 text-violet-800",
  "bg-amber-100 text-amber-800",
];

export default function Projects({ onOpen, search = "" }) {
  const [projects, setProjects] = useState([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setProjects(await api("/projects/"));
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function create(event) {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api("/projects/", { method: "POST", body: { name: name.trim() } });
      setName("");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const filtered = useMemo(
    () =>
      projects.filter((project) =>
        project.name.toLowerCase().includes(search.toLowerCase()),
      ),
    [projects, search],
  );

  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-teal-700">Workspace</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Projects</h1>
        <p className="mt-1 text-sm text-slate-500">
          Keep every team initiative organized in one place.
        </p>
      </div>

      <form
        onSubmit={create}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <span className="grid h-10 w-10 place-content-center rounded-xl bg-teal-50 text-teal-700">
          <Icon name="plus" />
        </span>
        <div className="min-w-48 flex-1">
          <label
            htmlFor="new-project"
            className="mb-1 block text-xs font-semibold text-slate-500"
          >
            Create a project
          </label>
          <input
            id="new-project"
            className="input"
            placeholder="e.g. Website redesign"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            required
          />
        </div>
        <button className="btn btn-primary mt-5" disabled={saving}>
          {saving ? "Creating..." : "Create project"}
        </button>
      </form>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      <div className="flex items-center justify-between">
        <h2 className="font-bold">
          All projects{" "}
          <span className="ml-1 text-sm font-medium text-slate-400">
            {filtered.length}
          </span>
        </h2>
        <span className="text-xs text-slate-500">
          Select a project to open its board
        </span>
      </div>
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-48 animate-pulse rounded-2xl bg-slate-200"
            />
          ))}
        </div>
      ) : filtered.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project, index) => {
            const initials = project.members.slice(0, 4);
            return (
              <li key={project.id}>
                <button
                  onClick={() => onOpen(project)}
                  className="group flex h-full w-full flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
                >
                  <div className="flex w-full items-start justify-between">
                    <span
                      className={`grid h-11 w-11 place-content-center rounded-xl text-lg font-bold ${COLORS[index % COLORS.length]}`}
                    >
                      {project.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="grid h-9 w-9 place-content-center rounded-full text-slate-400 transition group-hover:bg-teal-50 group-hover:text-teal-700">
                      <Icon name="arrow" size={17} />
                    </span>
                  </div>
                  <h3 className="mt-5 w-full truncate text-base font-bold">
                    {project.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {project.task_count}{" "}
                    {project.task_count === 1 ? "task" : "tasks"}
                  </p>
                  <div className="mt-5 flex w-full items-center justify-between border-t border-slate-100 pt-4">
                    <div className="flex -space-x-2">
                      {initials.map((member) => (
                        <span
                          key={member.id}
                          title={member.username}
                          className="grid h-8 w-8 place-content-center rounded-full border-2 border-white bg-slate-200 text-[10px] font-bold text-slate-700"
                        >
                          {member.username.slice(0, 1).toUpperCase()}
                        </span>
                      ))}
                      {project.members.length > initials.length && (
                        <span className="grid h-8 w-8 place-content-center rounded-full border-2 border-white bg-slate-100 text-[10px] font-semibold text-slate-500">
                          +{project.members.length - initials.length}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500">
                      {project.members.length} team{" "}
                      {project.members.length === 1 ? "member" : "members"}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
          <span className="mx-auto grid h-12 w-12 place-content-center rounded-2xl bg-teal-50 text-teal-700">
            <Icon name="projects" size={22} />
          </span>
          <h3 className="mt-4 font-bold">
            {search ? "No matching projects" : "No projects yet"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {search
              ? "Try a different search."
              : "Create a project above to give your team a place to plan."}
          </p>
        </div>
      )}
    </section>
  );
}
