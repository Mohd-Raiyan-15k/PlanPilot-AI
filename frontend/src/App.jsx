import { useEffect, useState } from "react";
import { api, auth } from "./api.js";
import Login from "./Login.jsx";
import Projects from "./Projects.jsx";
import Board from "./Board.jsx";
import Account from "./Account.jsx";
import UserManagement from "./UserManagement.jsx";
import Dashboard from "./Dashboard.jsx";
import Icon from "./Icon.jsx";

const NAVIGATION = [
  {
    group: "Workspace",
    links: [
      { id: "dashboard", label: "Dashboard", icon: "dashboard" },
      { id: "projects", label: "Projects", icon: "projects" },
    ],
  },
  {
    group: "Manage",
    links: [
      { id: "schedule", label: "Schedule", icon: "schedule" },
      { id: "board", label: "Task board", icon: "board" },
      { id: "activity", label: "Activity stream", icon: "activity" },
      { id: "team", label: "Teams and roles", icon: "team" },
    ],
  },
];
const VALID_PAGES = new Set(
  NAVIGATION.flatMap((section) => section.links.map((link) => link.id)),
);

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!auth.token);
  const [project, setProject] = useState(null);
  const [projectId, setProjectId] = useState(
    () => localStorage.getItem("planpilot-project") || "",
  );
  const [projectLoading, setProjectLoading] = useState(() =>
    Boolean(localStorage.getItem("planpilot-project")),
  );
  const [activePage, setActivePage] = useState(() => {
    const savedPage = localStorage.getItem("planpilot-page");
    return VALID_PAGES.has(savedPage) ? savedPage : "dashboard";
  });
  const [panel, setPanel] = useState("");
  const [search, setSearch] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem("planpilot-theme") === "dark",
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem("planpilot-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  useEffect(() => {
    if (auth.token) {
      api("/auth/me/")
        .then(setUser)
        .catch(() => auth.clear())
        .finally(() => setReady(true));
    }
  }, []);

  useEffect(() => {
    if (!user || !projectId) {
      setProjectLoading(false);
      return;
    }
    if (project && String(project.id) === projectId) {
      setProjectLoading(false);
      return;
    }

    let active = true;
    setProjectLoading(true);
    api(`/projects/${projectId}/`)
      .then((savedProject) => {
        if (active) setProject(savedProject);
      })
      .catch(() => {
        if (active) {
          localStorage.removeItem("planpilot-project");
          setProjectId("");
          setProject(null);
          setActivePage("dashboard");
        }
      })
      .finally(() => {
        if (active) setProjectLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, projectId, project]);

  useEffect(() => {
    if (!project) return;
    const id = String(project.id);
    localStorage.setItem("planpilot-project", id);
    if (projectId !== id) setProjectId(id);
  }, [project, projectId]);

  const navigate = (page) => {
    if (page === "board" && !project && !projectId) page = "projects";
    setPanel("");
    setActivePage(page);
    localStorage.setItem("planpilot-page", page);
    setNavOpen(false);
  };

  const openProject = (nextProject) => {
    setProject(nextProject);
    setProjectId(String(nextProject.id));
    localStorage.setItem("planpilot-project", String(nextProject.id));
    navigate("board");
  };

  const closeProject = () => {
    setProject(null);
    setProjectId("");
    localStorage.removeItem("planpilot-project");
    navigate("projects");
  };

  const goBackOnMobile = () => {
    if (panel) {
      setPanel("");
    } else if (activePage === "board" && project) {
      closeProject();
    } else {
      navigate("dashboard");
    }
  };

  if (!ready) return null;
  if (!user) return <Login onLogin={setUser} />;

  const logout = () => {
    auth.clear();
    setUser(null);
    setProject(null);
  };
  const openPanel = (name) => {
    setPanel(name);
    setNavOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {navOpen && (
        <button
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setNavOpen(false)}
        />
      )}
      <aside
        className={`${navOpen ? "fixed inset-y-0 left-0 z-40 flex" : "hidden"} w-64 max-w-[88vw] shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white px-4 py-5 dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-0 lg:flex lg:h-screen lg:max-w-none`}
      >
        <div className="mb-8 flex items-center justify-between gap-2">
          <button
            className="flex min-w-0 items-center gap-2.5 px-2 text-left"
            onClick={() => navigate("dashboard")}
          >
            <span className="grid h-9 w-9 shrink-0 place-content-center rounded-xl bg-teal-600 text-white">
              <Icon name="logo" size={20} />
            </span>
            <span className="min-w-0">
              <span className="block text-base font-extrabold tracking-tight">
                PlanPilot <span className="text-teal-700">AI</span>
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Project workspace
              </span>
            </span>
          </button>
          <button
            className="grid h-10 w-10 shrink-0 place-content-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            onClick={() => setNavOpen(false)}
            aria-label="Close navigation"
          >
            <Icon name="close" size={19} />
          </button>
        </div>

        <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
          <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">
            Workspace
          </span>
          <p className="mt-1 truncate text-sm font-semibold">
            {project?.name || "My workspace"}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {user.is_admin ? "Admin access" : "Employee workspace"}
          </p>
        </div>

        <nav className="flex-1 space-y-6" aria-label="Main navigation">
          {NAVIGATION.map((section) => (
            <div key={section.group}>
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                {section.group}
              </p>
              <div className="space-y-1">
                {section.links.map((link) => (
                  <button
                    key={link.id}
                    onClick={() => navigate(link.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${activePage === link.id && !panel ? "bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"}`}
                  >
                    <Icon name={link.icon} size={17} />
                    {link.label}
                    {activePage === link.id && !panel && (
                      <span className="ml-auto h-1.5 w-1.5 rounded-full bg-teal-600" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="space-y-1 border-t border-slate-100 pt-4 dark:border-slate-800">
          {user.is_admin && (
            <button
              onClick={() => openPanel("users")}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${panel === "users" ? "bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
            >
              <Icon name="team" size={17} />
              Manage users
            </button>
          )}
          <button
            onClick={() => openPanel("account")}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${panel === "account" ? "bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
          >
            <Icon name="account" size={17} />
            My account
          </button>
          <button
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Icon name="logout" size={17} />
            Sign out
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
          <span className="grid h-9 w-9 place-content-center rounded-full bg-teal-700 text-sm font-bold text-white">
            {user.username.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
              {user.username}
            </span>
            <span className="block text-xs capitalize text-slate-500 dark:text-slate-400">
              {user.is_admin ? "Administrator" : "Employee"}
            </span>
          </span>
          <button
            className="rounded-lg p-2 text-slate-500 hover:bg-white dark:hover:bg-slate-700"
            onClick={() => setDarkMode((value) => !value)}
            aria-label={`Switch to ${darkMode ? "light" : "dark"} mode`}
            title={`Switch to ${darkMode ? "light" : "dark"} mode`}
          >
            <Icon name={darkMode ? "sun" : "moon"} size={17} />
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="app-topbar sticky top-0 z-20 flex h-[72px] items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8 dark:border-slate-700 dark:bg-slate-900">
          <button
            className="flex-none rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            onClick={() => setNavOpen(true)}
            aria-label="Open navigation"
          >
            <Icon name="menu" />
          </button>
          <label className="flex h-10 min-w-0 max-w-xl flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-400 focus-within:border-teal-500 focus-within:bg-white dark:border-slate-700 dark:bg-slate-800 dark:focus-within:bg-slate-900">
            <Icon name="search" size={17} />
            <input
              className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100"
              placeholder="Search tasks, projects, people..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="ml-auto flex items-center gap-2">
            <button
              className="hidden rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 sm:inline-flex dark:text-slate-300 dark:hover:bg-slate-800"
              onClick={() => navigate("schedule")}
              aria-label="Open schedule"
              title="Schedule"
            >
              <Icon name="bell" size={18} />
            </button>
            <span className="hidden h-7 border-l border-slate-200 sm:block dark:border-slate-700" />
            <button
            className="app-user-button flex flex-none items-center gap-2 rounded-xl px-1.5 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 sm:px-2"
              onClick={() => openPanel("account")}
            >
              <span className="grid h-8 w-8 place-content-center rounded-full bg-teal-700 text-xs font-bold text-white">
                {user.username.slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden sm:block">
                <span className="app-username block max-w-32 truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {user.username}
                </span>
                <span className="app-user-role block text-[10px] capitalize text-slate-500 dark:text-slate-400">
                  {user.is_admin ? "Admin" : "Employee"}
                </span>
              </span>
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-[1600px] p-3 sm:p-6 lg:p-8">
          {(panel || activePage !== "dashboard") && (
            <button
              className="mb-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950 lg:hidden"
              onClick={goBackOnMobile}
            >
              <Icon name="arrow" size={16} className="rotate-180" />
              Go Back
            </button>
          )}
          {panel === "users" ? (
            <UserManagement user={user} onBack={() => setPanel("")} />
          ) : panel === "account" ? (
            <Account
              user={user}
              onUserUpdate={setUser}
              onBack={() => setPanel("")}
            />
          ) : activePage === "board" && projectLoading ? (
            <p className="py-16 text-center text-sm text-slate-500">
              Restoring your project...
            </p>
          ) : activePage === "board" && project ? (
            <Board
              project={project}
              user={user}
              search={search}
              onBack={closeProject}
            />
          ) : activePage === "projects" || activePage === "board" ? (
            <Projects search={search} onOpen={openProject} />
          ) : (
            <Dashboard
              key={activePage}
              user={user}
              page={activePage}
              search={search}
              onNavigate={navigate}
              onOpenProject={openProject}
            />
          )}
        </div>
      </main>
    </div>
  );
}
