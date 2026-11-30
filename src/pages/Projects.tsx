
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { FolderKanban, Plus, RefreshCw, Building2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import {
  createProject,
  createTower,
  getProjects,
  getTowers,
  WorkspaceProject,
  WorkspaceTower,
} from '../lib/workspace';

export function ProjectsPage() {
  const { user } = useAuth();

  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [towers, setTowers] = useState<WorkspaceTower[]>([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [projectName, setProjectName] = useState('');
  const [towerName, setTowerName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await getProjects();
      setProjects(result);
      setSelectedProject(current =>
        current && result.some(project => project.id === current)
          ? current
          : result[0]?.id ?? ''
      );
    } catch (err) {
      console.error('Failed to load projects:', err);
      setError('Unable to load projects. Please check your workspace access.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTowers = useCallback(async () => {
    if (!selectedProject) {
      setTowers([]);
      return;
    }

    try {
      setTowers(await getTowers(selectedProject));
    } catch (err) {
      console.error('Failed to load towers:', err);
      setError('Unable to load towers for this project.');
    }
  }, [selectedProject]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    void loadTowers();
  }, [loadTowers]);

  async function handleCreateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !projectName.trim()) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const id = await createProject(projectName, user.uid);
      setProjectName('');
      setSuccess('Project created successfully.');
      await loadProjects();
      setSelectedProject(id);
    } catch (err) {
      console.error('Project creation failed:', err);
      setError('Could not create project. Check your workspace permissions.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTower(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !selectedProject || !towerName.trim()) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await createTower(selectedProject, towerName, user.uid);
      setTowerName('');
      setSuccess('Tower created successfully.');
      await loadTowers();
    } catch (err) {
      console.error('Tower creation failed:', err);
      setError('Could not create tower. Check your workspace permissions.');
    } finally {
      setSaving(false);
    }
  }

  const selectedProjectName =
    projects.find(project => project.id === selectedProject)?.name ?? '';

  const card =
    'rounded-2xl border border-black/10 bg-white p-6 shadow-sm transition-colors dark:border-white/10 dark:bg-white/[0.04]';

  const input =
    'min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 dark:border-white/10 dark:bg-white/[0.05] dark:text-white dark:placeholder:text-white/35';

  const primaryButton =
    'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-medium text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50';

  const mutedText = 'text-slate-500 dark:text-white/45';
  const heading = 'font-semibold text-slate-900 dark:text-white';

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-blue-700 dark:text-blue-400">
            Workspace
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Projects & Towers
          </h1>
          <p className={`mt-2 text-sm ${mutedText}`}>
            Manage your company's projects and their towers in one place.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadProjects()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-black/10 px-4 py-2.5 text-sm text-slate-700 transition hover:bg-black/5 disabled:opacity-50 dark:border-white/10 dark:text-white/75 dark:hover:bg-white/10"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </header>

      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-400/10 dark:text-red-300">
          {error}
        </div>
      )}

      {success && (
        <div role="status" className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700 dark:border-blue-400/20 dark:bg-blue-400/10 dark:text-blue-300">
          {success}
        </div>
      )}

      <section className={`${card} mb-8`}>
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700 dark:bg-blue-400/10 dark:text-blue-400">
            <Plus size={20} />
          </div>
          <div>
            <h2 className={heading}>Create a project</h2>
            <p className={`text-sm ${mutedText}`}>
              Add a new project to the shared workspace.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateProject} className="flex flex-col gap-3 sm:flex-row">
          <input
            value={projectName}
            onChange={event => setProjectName(event.target.value)}
            placeholder="Enter project name"
            maxLength={120}
            required
            className={input}
          />
          <button type="submit" disabled={saving || !projectName.trim()} className={primaryButton}>
            <Plus size={16} />
            {saving ? 'Saving...' : 'Add project'}
          </button>
        </form>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <div className="mb-5 flex items-center gap-3">
            <FolderKanban size={21} className="text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className={heading}>Projects</h2>
              <p className={`text-sm ${mutedText}`}>
                {projects.length} project{projects.length === 1 ? '' : 's'} found
              </p>
            </div>
          </div>

          {loading ? (
            <p className={`py-8 text-center text-sm ${mutedText}`}>Loading projects...</p>
          ) : projects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-black/15 px-4 py-10 text-center dark:border-white/15">
              <FolderKanban size={28} className="mx-auto mb-3 text-slate-400 dark:text-white/30" />
              <p className={heading}>No projects yet</p>
              <p className={`mt-1 text-sm ${mutedText}`}>Create your first project above.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {projects.map(project => (
                <button
                  type="button"
                  key={project.id}
                  onClick={() => {
                    setSelectedProject(project.id);
                    setError('');
                    setSuccess('');
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border p-4 text-left transition ${
                    selectedProject === project.id
                      ? 'border-blue-500 bg-blue-50 dark:border-blue-400/50 dark:bg-blue-400/10'
                      : 'border-black/10 hover:border-black/20 hover:bg-black/[0.03] dark:border-white/10 dark:hover:border-white/20 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900 dark:text-white">
                      {project.name}
                    </span>
                    <span className={`mt-1 block text-xs ${mutedText}`}>
                      Project ID: {project.id}
                    </span>
                  </span>
                  <FolderKanban size={19} className="ml-3 shrink-0 text-blue-700 dark:text-blue-400" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className={card}>
          <div className="mb-5 flex items-center gap-3">
            <Building2 size={21} className="text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className={heading}>Towers</h2>
              <p className={`text-sm ${mutedText}`}>
                {selectedProjectName || 'Select a project'}
              </p>
            </div>
          </div>

          {selectedProject ? (
            <>
              <form onSubmit={handleCreateTower} className="mb-5 flex flex-col gap-2 sm:flex-row">
                <input
                  value={towerName}
                  onChange={event => setTowerName(event.target.value)}
                  placeholder="Enter tower name"
                  maxLength={120}
                  required
                  className={input}
                />
                <button type="submit" disabled={saving || !towerName.trim()} className={primaryButton}>
                  <Plus size={15} />
                  Add tower
                </button>
              </form>

              {towers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-black/15 px-4 py-10 text-center dark:border-white/15">
                  <Building2 size={28} className="mx-auto mb-3 text-slate-400 dark:text-white/30" />
                  <p className={heading}>No towers yet</p>
                  <p className={`mt-1 text-sm ${mutedText}`}>
                    Add the first tower to this project.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {towers.map(tower => (
                    <div
                      key={tower.id}
                      className="flex items-center justify-between rounded-xl border border-black/10 p-4 dark:border-white/10"
                    >
                      <span className="font-medium text-slate-900 dark:text-white">
                        {tower.name}
                      </span>
                      <Building2 size={18} className="text-blue-700 dark:text-blue-400" />
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-black/15 px-4 py-10 text-center dark:border-white/15">
              <p className={`text-sm ${mutedText}`}>
                Select a project to view and manage its towers.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
