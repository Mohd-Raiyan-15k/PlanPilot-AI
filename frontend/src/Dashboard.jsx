import { useEffect, useMemo, useState } from "react";
import { api } from "./api.js";
import Icon from "./Icon.jsx";

const asDate = (value) => new Date(`${value}T00:00:00`);
const formatDate = (value, options = { month: "short", day: "numeric" }) =>
  new Date(
    value.includes("T") ? value : `${value}T00:00:00`,
  ).toLocaleDateString(undefined, options);

function StatCard({ label, value, caption, icon, tone = "teal" }) {
  const toneClass = {
    teal: "bg-teal-50 text-teal-700",
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
    violet: "bg-violet-50 text-violet-700",
  }[tone];
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight">{value}</p>
        </div>
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneClass}`}
        >
          <Icon name={icon} size={19} />
        </span>
      </div>
      <p className="mt-4 text-xs text-slate-500">{caption}</p>
    </article>
  );
}

function Panel({ title, subtitle, action, children, className = "" }) {
  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold tracking-tight">{title}</h2>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function ActivityList({ entries, onOpenProject }) {
  if (!entries.length)
    return (
      <p className="py-8 text-center text-sm text-slate-500">
        Your project updates will show here.
      </p>
    );
  return (
    <ol className="space-y-4">
      {entries.map((entry) => (
        <li key={`${entry.project_id}-${entry.id}`} className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-700">
            {entry.actor_name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 border-b border-slate-100 pb-3 last:border-0">
            <p className="text-sm leading-5">
              <span className="font-semibold">{entry.actor_name}</span>{" "}
              {entry.details.toLowerCase()}
              {entry.task_title && entry.action !== "task_deleted" ? (
                <>
                  : <span className="font-medium">{entry.task_title}</span>
                </>
              ) : null}
            </p>
            <button
              className="mt-1 text-xs font-medium text-teal-700 hover:underline"
              onClick={() => onOpenProject(entry.project)}
            >
              {entry.project_name}
            </button>
            <time
              className="ml-2 text-xs text-slate-400"
              dateTime={entry.created_at}
            >
              {formatDate(entry.created_at, {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function Dashboard({
  user,
  page,
  onNavigate,
  onOpenProject,
  search = "",
}) {
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [draft, setDraft] = useState({
    title: "",
    project: "",
    assignee: "",
    priority: "medium",
    due_date: "",
  });

  async function loadDashboard() {
    setError("");
    const [projectData, taskData] = await Promise.all([
      api("/projects/"),
      api("/tasks/"),
    ]);
    const feeds = await Promise.all(
      projectData.map(async (project) => {
        try {
          const feed = await api(`/projects/${project.id}/activity/`);
          return feed.map((item) => ({
            ...item,
            project: project.id,
            project_name: project.name,
          }));
        } catch {
          return [];
        }
      }),
    );
    setProjects(projectData);
    setTasks(taskData);
    setActivities(
      feeds
        .flat()
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 60),
    );
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadDashboard()
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  useEffect(() => {
    if (!draft.project && projects.length)
      setDraft((current) => ({ ...current, project: String(projects[0].id) }));
  }, [projects, draft.project]);

  const projectById = useMemo(
    () => Object.fromEntries(projects.map((project) => [project.id, project])),
    [projects],
  );
  const activeTasks = tasks.filter((task) => task.status === "in_progress");
  const doneTasks = tasks.filter((task) => task.status === "done");
  const todoTasks = tasks.filter((task) => task.status === "todo");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const nextThreeDays = new Date(today);
  nextThreeDays.setDate(nextThreeDays.getDate() + 3);
  const dueSoon = tasks
    .filter(
      (task) =>
        task.due_date &&
        task.status !== "done" &&
        asDate(task.due_date) <= nextThreeDays,
    )
    .filter((task) => user.is_admin || task.assignee === user.id)
    .sort((a, b) => asDate(a.due_date) - asDate(b.due_date));
  const scheduleTasks = tasks
    .filter((task) => task.due_date && task.status !== "done")
    .filter((task) => user.is_admin || task.assignee === user.id)
    .filter((task) =>
      `${task.title} ${projectById[task.project]?.name || ""} ${task.assignee_name || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) => asDate(a.due_date) - asDate(b.due_date));
  const overdue = dueSoon.filter((task) => asDate(task.due_date) < today);
  const matchingTasks = tasks.filter((task) =>
    `${task.title} ${projectById[task.project]?.name || ""} ${task.assignee_name || ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const total = tasks.length;
  const performance = Math.round(total ? (doneTasks.length / total) * 100 : 0);
  const heading =
    {
      dashboard: "Your workspace at a glance",
      schedule: "Schedule",
      activity: "Activity stream",
      team: "Teams and roles",
    }[page] || "Your workspace at a glance";

  async function addQuickTask(event) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.project) return;
    try {
      await api("/tasks/", {
        method: "POST",
        body: {
          project: Number(draft.project),
          title: draft.title.trim(),
          priority: draft.priority,
          due_date: draft.due_date || null,
          assignee: draft.assignee || null,
        },
      });
      setDraft((current) => ({
        ...current,
        title: "",
        due_date: "",
        assignee: "",
      }));
      setQuickTaskOpen(false);
      await loadDashboard();
    } catch (err) {
      setError(err.message);
    }
  }

  const greeting =
    new Date().getHours() < 12
      ? "Good morning"
      : new Date().getHours() < 18
        ? "Good afternoon"
        : "Good evening";

  if (loading)
    return (
      <div className="grid min-h-96 place-items-center text-sm text-slate-500">
        Loading your workspace...
      </div>
    );

  const teamMembers = new Map();
  projects.forEach((project) =>
    project.members.forEach((member) => {
      const existing = teamMembers.get(member.id) || {
        ...member,
        projects: [],
      };
      existing.projects.push(project.name);
      teamMembers.set(member.id, existing);
    }),
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-teal-700">
            {new Date().toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </p>
          <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
            {page === "dashboard" ? `${greeting}, ${user.username}` : heading}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {page === "dashboard"
              ? "Here’s what’s happening across your projects."
              : "A clear view of your team’s work and progress."}
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            className="btn btn-ghost flex-1 justify-center sm:flex-initial"
            onClick={() => onNavigate("projects")}
          >
            View projects{" "}
            <Icon name="arrow" size={16} className="ml-1 inline" />
          </button>
          <button
            className="btn btn-primary flex-1 justify-center sm:flex-initial"
            onClick={() => setQuickTaskOpen(true)}
            disabled={!projects.length}
          >
            <Icon name="plus" size={17} className="mr-1 inline" />
            Add task
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {search.trim() && page === "dashboard" && (
        <Panel
          title={`Search results for “${search.trim()}”`}
          subtitle={`${matchingTasks.length} matching tasks`}
        >
          {matchingTasks.length ? (
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {matchingTasks.slice(0, 9).map((task) => (
                <li key={task.id}>
                  <button
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left hover:border-teal-200"
                    onClick={() =>
                      projectById[task.project] &&
                      onOpenProject(projectById[task.project])
                    }
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {task.title}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {projectById[task.project]?.name} ·{" "}
                        {task.assignee_name || "Unassigned"}
                      </span>
                    </span>
                    <Icon name="arrow" size={16} className="text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-5 text-sm text-slate-500">
              No tasks match this search.
            </p>
          )}
        </Panel>
      )}

      {page === "dashboard" && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard
              label="Total tasks"
              value={total}
              caption={`${projects.length} active ${projects.length === 1 ? "project" : "projects"}`}
              icon="board"
              tone="blue"
            />
            <StatCard
              label="In progress"
              value={activeTasks.length}
              caption="Currently being worked on"
              icon="activity"
              tone="teal"
            />
            <StatCard
              label="Completed"
              value={doneTasks.length}
              caption={`${performance}% of all tasks`}
              icon="check"
              tone="violet"
            />
            <StatCard
              label="Needs attention"
              value={overdue.length}
              caption={`${todoTasks.length} tasks waiting to start`}
              icon="schedule"
              tone={overdue.length ? "amber" : "blue"}
            />
          </div>

          {overdue.length > 0 && (
            <button
              className="flex w-full items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900"
              onClick={() => onNavigate("schedule")}
            >
              <span>
                <strong>{overdue.length} overdue</strong> task
                {overdue.length === 1 ? "" : "s"} need attention.
              </span>
              <Icon name="arrow" />
            </button>
          )}

          <div className="grid gap-5">
            <Panel
              title="Upcoming schedule"
              subtitle="Due dates that need your attention"
              action={
                <button
                  className="text-xs font-semibold text-teal-700 hover:underline"
                  onClick={() => onNavigate("schedule")}
                >
                  View all
                </button>
              }
            >
              {dueSoon.length ? (
                <ol className="space-y-3">
                  {dueSoon.slice(0, 4).map((task) => (
                    <li key={task.id}>
                      <button
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left hover:border-teal-200 hover:bg-teal-50/40"
                        onClick={() =>
                          projectById[task.project] &&
                          onOpenProject(projectById[task.project])
                        }
                      >
                        <span
                          className={`grid h-11 w-11 shrink-0 place-content-center rounded-lg text-center ${asDate(task.due_date) < today ? "bg-red-50 text-red-700" : "bg-teal-50 text-teal-700"}`}
                        >
                          <span className="text-[10px] uppercase">
                            {asDate(task.due_date).toLocaleDateString(
                              undefined,
                              { month: "short" },
                            )}
                          </span>
                          <strong className="text-sm leading-4">
                            {asDate(task.due_date).getDate()}
                          </strong>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {task.title}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-slate-500">
                            {projectById[task.project]?.name} ·{" "}
                            {task.assignee_name || "Unassigned"}
                          </span>
                        </span>
                        <Icon
                          name="arrow"
                          size={16}
                          className="text-slate-400"
                        />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">
                  No upcoming deadlines. Add a due date to a task to see it
                  here.
                </p>
              )}
            </Panel>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel
              title="Your projects"
              subtitle="Jump back into a workspace"
              action={
                <button
                  className="text-xs font-semibold text-teal-700 hover:underline"
                  onClick={() => onNavigate("projects")}
                >
                  All projects
                </button>
              }
            >
              {projects.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {projects.slice(0, 4).map((project) => (
                    <button
                      key={project.id}
                      onClick={() => onOpenProject(project)}
                      className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-teal-300 hover:shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="grid h-9 w-9 place-content-center rounded-lg bg-teal-50 text-sm font-bold text-teal-700">
                          {project.name.slice(0, 1).toUpperCase()}
                        </span>
                        <Icon
                          name="arrow"
                          size={16}
                          className="text-slate-400"
                        />
                      </div>
                      <p className="mt-3 truncate text-sm font-bold">
                        {project.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {project.task_count} tasks · {project.members.length}{" "}
                        members
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-slate-500">
                  Create your first project to start organizing team work.
                </p>
              )}
            </Panel>
            <Panel
              title="Recent activity"
              subtitle="The latest updates from your team"
              action={
                <button
                  className="text-xs font-semibold text-teal-700 hover:underline"
                  onClick={() => onNavigate("activity")}
                >
                  See activity
                </button>
              }
            >
              <ActivityList
                entries={activities.slice(0, 5)}
                onOpenProject={(id) => {
                  const project = projectById[id];
                  if (project) onOpenProject(project);
                }}
              />
            </Panel>
          </div>
        </>
      )}

      {page === "schedule" && (
        <Panel
          title="Deadlines and tasks"
          subtitle="Open a project from a task to update its status or due date"
        >
          {scheduleTasks.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="pb-3 font-semibold">Task</th>
                    <th className="pb-3 font-semibold">Project</th>
                    <th className="pb-3 font-semibold">Assignee</th>
                    <th className="pb-3 font-semibold">Due date</th>
                    <th className="pb-3 font-semibold">Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {scheduleTasks.map((task) => (
                    <tr
                      key={task.id}
                      className="border-b border-slate-50 last:border-0"
                    >
                      <td className="py-4 font-semibold">{task.title}</td>
                      <td className="py-4 text-slate-500">
                        {projectById[task.project]?.name}
                      </td>
                      <td className="py-4 text-slate-500">
                        {task.assignee_name || "Unassigned"}
                      </td>
                      <td
                        className={`py-4 font-medium ${asDate(task.due_date) < today ? "text-red-600" : "text-slate-600"}`}
                      >
                        {formatDate(task.due_date, {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="py-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs capitalize text-slate-600">
                          {task.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-4 text-right">
                        <button
                          className="text-teal-700 hover:underline"
                          onClick={() =>
                            projectById[task.project] &&
                            onOpenProject(projectById[task.project])
                          }
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-slate-500">
              No tasks have a due date yet.
            </p>
          )}
        </Panel>
      )}

      {page === "activity" && (
        <Panel
          title="Recent project activity"
          subtitle="Latest 60 actions across your projects"
        >
          <ActivityList
            entries={activities.filter((entry) =>
              `${entry.actor_name} ${entry.details} ${entry.task_title} ${entry.project_name}`
                .toLowerCase()
                .includes(search.toLowerCase()),
            )}
            onOpenProject={(id) => {
              const project = projectById[id];
              if (project) onOpenProject(project);
            }}
          />
        </Panel>
      )}

      {page === "team" && (
        <Panel
          title="Project team members"
          subtitle="People who share a project with you"
        >
          {teamMembers.size ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[...teamMembers.values()].map((member) => (
                <article
                  key={member.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-content-center rounded-full bg-teal-100 font-bold text-teal-800">
                      {member.username.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">
                        {member.username}
                      </p>
                      <p className="text-xs text-slate-500">
                        {member.is_admin ? "Admin" : "Employee"}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">
                    {member.projects.join(", ")}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-slate-500">
              Join or create a project to see your team.
            </p>
          )}
        </Panel>
      )}

      {quickTaskOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setQuickTaskOpen(false);
          }}
        >
          <form
            onSubmit={addQuickTask}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold">Add a task</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Capture a task and give it an owner and due date.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setQuickTaskOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <label className="block text-sm font-semibold">
              Task name
              <input
                className="input mt-1.5"
                autoFocus
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder="What needs to be done?"
                required
              />
            </label>
            <label className="block text-sm font-semibold">
              Project
              <select
                className="input mt-1.5"
                value={draft.project}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    project: event.target.value,
                    assignee: "",
                  })
                }
                required
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-semibold">
                Assignee
                <select
                  className="input mt-1.5"
                  value={draft.assignee}
                  onChange={(event) =>
                    setDraft({ ...draft, assignee: event.target.value })
                  }
                >
                  <option value="">Unassigned</option>
                  {(user.is_admin
                    ? projectById[draft.project]?.members || []
                    : (projectById[draft.project]?.members || []).filter(
                        (member) => member.id === user.id,
                      )
                  ).map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.username}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Priority
                <select
                  className="input mt-1.5"
                  value={draft.priority}
                  onChange={(event) =>
                    setDraft({ ...draft, priority: event.target.value })
                  }
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
              <label className="text-sm font-semibold">
                Due date
                <input
                  className="input mt-1.5"
                  type="date"
                  value={draft.due_date}
                  onChange={(event) =>
                    setDraft({ ...draft, due_date: event.target.value })
                  }
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setQuickTaskOpen(false)}
              >
                Cancel
              </button>
              <button className="btn btn-primary">Create task</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
