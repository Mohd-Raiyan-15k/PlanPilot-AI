import { useEffect, useState } from "react";
import { api } from "./api.js";

const COLUMNS = [
  { key: "todo", label: "To do" },
  { key: "in_progress", label: "In progress" },
  { key: "done", label: "Done" },
];
const PRIORITY = {
  high: "bg-red-100 text-red-700",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-slate-200 text-slate-700",
};

export default function Board({ project, user, search = "", onBack }) {
  const [tasks, setTasks] = useState([]);
  const [stats, setStats] = useState(null);
  const [members, setMembers] = useState(project.members);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");
  const [assignee, setAssignee] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [activityOpen, setActivityOpen] = useState(false);
  const [activity, setActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [memberName, setMemberName] = useState("");
  const isOwner = project.owner === user.username;
  const assignableMembers = user.is_admin
    ? members
    : members.filter((member) => member.id === user.id);
  const visibleTasks = tasks.filter(
    (task) =>
      (assigneeFilter === "all" ||
        (assigneeFilter === "unassigned"
          ? !task.assignee
          : String(task.assignee) === assigneeFilter)) &&
      `${task.title} ${task.assignee_name || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );

  const load = async () => {
    const [t, s] = await Promise.all([
      api(`/tasks/?project=${project.id}`),
      api(`/projects/${project.id}/stats/`),
    ]);
    setTasks(t);
    setStats(s);
  };
  const loadActivity = async () => {
    setActivityLoading(true);
    try {
      setActivity(await api(`/projects/${project.id}/activity/`));
    } catch (e) {
      setError(e.message);
    } finally {
      setActivityLoading(false);
    }
  };
  const refreshBoard = async () => {
    await load();
    if (activityOpen) await loadActivity();
  };
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [project.id]);

  const run = async (label, fn) => {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const addTask = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    run("add", async () => {
      await api("/tasks/", {
        method: "POST",
        body: {
          project: project.id,
          title,
          priority,
          assignee: assignee || null,
          due_date: dueDate || null,
        },
      });
      setTitle("");
      setAssignee("");
      setDueDate("");
      await refreshBoard();
    });
  };

  const move = (id, status) =>
    run("move", async () => {
      const task = tasks.find((item) => item.id === id);
      if (status !== "todo" && !task?.assignee) {
        throw new Error(
          "Assign this task to a team member before starting or completing it.",
        );
      }
      setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status } : t))); // optimistic
      await api(`/tasks/${id}/`, { method: "PATCH", body: { status } });
      await refreshBoard();
    });

  const remove = (id) =>
    run("delete", async () => {
      await api(`/tasks/${id}/`, { method: "DELETE" });
      await refreshBoard();
    });

  const updateDueDate = (id, value) =>
    run(`due-${id}`, async () => {
      await api(`/tasks/${id}/`, {
        method: "PATCH",
        body: { due_date: value || null },
      });
      await refreshBoard();
    });

  const assign = (id, value) =>
    run(`assign-${id}`, async () => {
      await api(`/tasks/${id}/`, {
        method: "PATCH",
        body: { assignee: value || null },
      });
      await refreshBoard();
    });

  const breakdown = (id) =>
    run(`ai-${id}`, async () => {
      await api(`/tasks/${id}/ai/breakdown/`, {
        method: "POST",
        body: { create: true },
      });
      await refreshBoard();
    });

  const summarize = () =>
    run("summary", async () => {
      const r = await api(`/projects/${project.id}/ai/summary/`, {
        method: "POST",
        body: {},
      });
      setSummary(r.summary);
    });

  const addMember = (e) => {
    e.preventDefault();
    run("member", async () => {
      const p = await api(`/projects/${project.id}/add_member/`, {
        method: "POST",
        body: { username: memberName },
      });
      setMembers(p.members);
      setMemberName("");
      if (activityOpen) await loadActivity();
    });
  };

  const reminderDate = new Date();
  reminderDate.setHours(0, 0, 0, 0);
  const reminderLimit = new Date(reminderDate);
  reminderLimit.setDate(reminderLimit.getDate() + 3);
  const dueReminders = tasks.filter((task) => {
    if (!task.due_date || task.status === "done") return false;
    if (!user.is_admin && task.assignee !== user.id) return false;
    return new Date(`${task.due_date}T00:00:00`) <= reminderLimit;
  });
  const overdueCount = dueReminders.filter(
    (task) => new Date(`${task.due_date}T00:00:00`) < reminderDate,
  ).length;

  return (
    <div>
      <button className="mb-3 text-sm text-teal-700 underline" onClick={onBack}>
        Back to projects
      </button>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold">{project.name}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {stats
              ? `${stats.completion_pct}% complete, ${stats.total} tasks`
              : "Loading tasks"}
          </p>
          <div
            className="mt-3 flex flex-wrap items-center gap-2"
            aria-label="Project team"
          >
            <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Team
            </span>
            {members.map((member) => (
              <span
                key={member.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 text-xs font-medium"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-[10px] font-bold text-white">
                  {member.username.slice(0, 1).toUpperCase()}
                </span>
                {member.username}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-ghost"
            onClick={() => {
              setActivityOpen((open) => !open);
              if (!activityOpen) loadActivity();
            }}
          >
            {activityOpen ? "Hide activity" : "Activity"}
          </button>
          <button
            className="btn btn-primary"
            onClick={summarize}
            disabled={busy === "summary"}
          >
            {busy === "summary" ? "Summarizing" : "Summarize with AI"}
          </button>
        </div>
      </div>

      {activityOpen && (
        <section
          className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          aria-label="Project activity"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold">Recent activity</h3>
            {activityLoading && (
              <span className="text-xs text-slate-500">Updating...</span>
            )}
          </div>
          {activity.length ? (
            <ol className="max-h-72 space-y-3 overflow-y-auto">
              {activity.map((entry) => (
                <li
                  key={entry.id}
                  className="flex gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-800">
                    {entry.actor_name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="font-semibold">{entry.actor_name}</span>{" "}
                      {entry.details.toLowerCase()}
                      {entry.task_title && entry.action !== "task_deleted" ? (
                        <>
                          :{" "}
                          <span className="font-medium">
                            {entry.task_title}
                          </span>
                        </>
                      ) : null}
                    </p>
                    <time
                      className="mt-1 block text-xs text-slate-500"
                      dateTime={entry.created_at}
                    >
                      {new Date(entry.created_at).toLocaleString()}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            !activityLoading && (
              <p className="text-sm text-slate-500">No activity yet.</p>
            )
          )}
        </section>
      )}

      {dueReminders.length > 0 && (
        <section
          className={`mb-5 rounded-xl border p-4 ${overdueCount ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}
          aria-label="Due date reminders"
        >
          <div className="flex items-start gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/70 text-sm font-bold"
              aria-hidden="true"
            >
              {overdueCount ? "!" : "i"}
            </span>
            <div>
              <h3 className="font-bold">
                {overdueCount ? `${overdueCount} overdue` : "Due soon"}
                {overdueCount && dueReminders.length > overdueCount
                  ? `, ${dueReminders.length - overdueCount} due within 3 days`
                  : !overdueCount
                    ? ` - ${dueReminders.length} task${dueReminders.length === 1 ? "" : "s"} due within 3 days`
                    : ""}
              </h3>
              <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {dueReminders.slice(0, 4).map((task) => (
                  <li key={task.id}>
                    <span className="font-medium">{task.title}</span> -{" "}
                    {new Date(`${task.due_date}T00:00:00`).toLocaleDateString()}
                  </li>
                ))}
                {dueReminders.length > 4 && (
                  <li>and {dueReminders.length - 4} more</li>
                )}
              </ul>
            </div>
          </div>
        </section>
      )}

      {stats && (
        <div
          className="mb-4 h-2 overflow-hidden rounded bg-slate-200"
          aria-label="Completion"
        >
          <div
            className="h-full bg-teal-600 transition-all"
            style={{ width: `${stats.completion_pct}%` }}
          />
        </div>
      )}
      {summary && (
        <div className="mb-4 rounded-lg border border-teal-600/30 bg-teal-50 p-4 text-sm">
          {summary}
        </div>
      )}
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

      <form
        onSubmit={addTask}
        className="mb-4 grid grid-cols-2 items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex sm:flex-wrap"
      >
        <input
          className="input col-span-2 min-w-0 sm:min-w-56 sm:flex-1"
          placeholder="What needs to be done?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <select
          className="input w-full min-w-0 sm:w-auto sm:min-w-32"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          aria-label="Task priority"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
        <select
          className="input w-full min-w-0 sm:w-auto sm:min-w-40"
          value={assignee}
          onChange={(e) => setAssignee(e.target.value)}
          aria-label="Assign task to"
        >
          <option value="">Unassigned</option>
          {assignableMembers.map((member) => (
            <option key={member.id} value={member.id}>
              {member.username}
            </option>
          ))}
        </select>
        <label className="col-span-2 flex min-w-0 items-center gap-2 text-sm font-medium text-slate-600 sm:col-span-auto">
          Due
          <input
            className="input min-w-0 flex-1 sm:w-auto sm:flex-initial"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label="Task due date"
          />
        </label>
        <button className="btn btn-primary col-span-2 min-h-11 px-5 sm:col-span-auto">+ Add task</button>
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold text-slate-600">
          Show tasks for
        </span>
        <select
          className="input w-auto min-w-40"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          aria-label="Filter tasks by assignee"
        >
          <option value="all">Everyone</option>
          <option value="unassigned">Unassigned</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.username}
            </option>
          ))}
        </select>
      </div>

      <p className="mb-2 text-xs text-slate-500 md:hidden">
        Swipe sideways to view each task stage.
      </p>
      <div className="-mx-3 flex snap-x snap-proximity gap-3 overflow-x-auto overscroll-x-contain px-3 pb-3 md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
        {COLUMNS.map((col) => (
          <section
            key={col.key}
            className="min-h-[200px] w-[86vw] max-w-sm flex-none snap-start rounded-xl bg-slate-100 p-3 md:w-auto md:max-w-none"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const id = Number(e.dataTransfer.getData("id"));
              if (id) move(id, col.key);
            }}
          >
            <h3 className="mb-2 text-sm font-extrabold">
              {col.label} (
              {visibleTasks.filter((t) => t.status === col.key).length})
            </h3>
            <div className="space-y-2">
              {visibleTasks
                .filter((t) => t.status === col.key)
                .map((t) => (
                  <article
                    key={t.id}
                    draggable={Boolean(t.assignee)}
                    onDragStart={(e) => {
                      if (t.assignee) e.dataTransfer.setData("id", t.id);
                    }}
                    className={`rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition hover:shadow-md ${t.assignee ? "cursor-grab hover:-translate-y-0.5" : "cursor-not-allowed opacity-80"}`}
                  >
                    <div className="text-sm font-semibold leading-5">
                      {t.title}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-semibold ${PRIORITY[t.priority]}`}
                      >
                        {t.priority}
                      </span>
                      <div className="flex items-center gap-3 text-xs">
                        <button
                          className="text-teal-700 underline"
                          onClick={() => breakdown(t.id)}
                          disabled={busy === `ai-${t.id}`}
                        >
                          {busy === `ai-${t.id}`
                            ? "Splitting"
                            : "Split with AI"}
                        </button>
                        {(user.is_admin || t.assignee === user.id) && (
                          <button
                            className="text-red-600 underline"
                            onClick={() => remove(t.id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                      <span>Due date</span>
                      <input
                        className="rounded-md border border-slate-200 bg-transparent px-2 py-1 text-xs text-slate-600 focus:border-teal-600 focus:outline-none"
                        type="date"
                        value={t.due_date || ""}
                        onChange={(e) => updateDueDate(t.id, e.target.value)}
                        disabled={
                          (!user.is_admin && t.assignee !== user.id) ||
                          busy === `due-${t.id}`
                        }
                        aria-label={`Due date for ${t.title}`}
                      />
                    </div>
                    <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-800">
                        {t.assignee_name
                          ? t.assignee_name.slice(0, 1).toUpperCase()
                          : "?"}
                      </span>
                      {user.is_admin ||
                      !t.assignee ||
                      t.assignee === user.id ? (
                        <select
                          className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium text-slate-600 hover:border-slate-200 focus:border-teal-600 focus:outline-none"
                          value={t.assignee || ""}
                          onChange={(e) => assign(t.id, e.target.value)}
                          disabled={busy === `assign-${t.id}`}
                          aria-label={`Assign ${t.title}`}
                        >
                          <option value="">Unassigned</option>
                          {assignableMembers.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.username}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="min-w-0 flex-1 px-1.5 text-xs font-medium text-slate-600">
                          {t.assignee_name}
                        </span>
                      )}
                    </div>
                    {!t.assignee && (
                      <p className="mt-1 pl-9 text-[11px] text-amber-700">
                        Assign a teammate to start this task.
                      </p>
                    )}
                    {t.assignee &&
                      (user.is_admin || t.assignee === user.id) && (
                        <label className="mt-3 flex min-h-11 items-center gap-2 border-t border-slate-100 pt-2.5 text-xs font-medium text-slate-500 md:hidden">
                          Move task
                          <select
                            className="input min-h-10 min-w-0 flex-1"
                            value={t.status}
                            onChange={(e) => move(t.id, e.target.value)}
                            disabled={busy === "move"}
                            aria-label={`Move ${t.title} to a different stage`}
                          >
                            {COLUMNS.map((status) => (
                              <option key={status.key} value={status.key}>
                                {status.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                  </article>
                ))}
            </div>
          </section>
        ))}
      </div>

      {(isOwner || user.is_admin) && (
        <form onSubmit={addMember} className="mt-6 flex max-w-sm gap-2">
          <input
            className="input"
            placeholder="Add member by username"
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
          />
          <button className="btn btn-ghost whitespace-nowrap">
            Add member
          </button>
        </form>
      )}
    </div>
  );
}
