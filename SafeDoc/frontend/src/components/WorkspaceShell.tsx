import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Search, Sparkles, UserCircle2 } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { api, useAuth } from '../context/AuthContext';

interface WorkspaceShellProps {
  children: React.ReactNode;
}

const titles: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'My Cloud', subtitle: 'Your documents, shared spaces, and storage health at a glance.' },
  '/files': { title: 'File Library', subtitle: 'Organize, upload, and move documents inside your workspace.' },
  '/shared': { title: 'Shared With Me', subtitle: 'Everything collaborators have shared with your account.' },
  '/activity': { title: 'Activity Timeline', subtitle: 'Track uploads, downloads, edits, shares, and admin actions.' },
  '/profile': { title: 'Profile', subtitle: 'Manage your account, avatar, and storage preferences.' },
  '/admin': { title: 'Admin Console', subtitle: 'Monitor users, files, jobs, and system-wide activity.' },
};

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [search, setSearch] = useState('');
  const [unseenCount, setUnseenCount] = useState(0);
  const meta = titles[location.pathname] || titles['/'];

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/files?search=${encodeURIComponent(query)}` : '/files');
  };

  useEffect(() => {
    if (!profile?.id) return;
    const loadUnseenActivity = async () => {
      try {
        const res = await api.get('/activity?limit=100');
        const lastSeen = localStorage.getItem(`docman_activity_seen_${profile.id}`);
        setUnseenCount(lastSeen
          ? res.data.filter((activity: any) => new Date(activity.created_at) > new Date(lastSeen)).length
          : res.data.length);
      } catch (err) {
        console.error('Failed to load notifications:', err);
      }
    };
    loadUnseenActivity();
  }, [profile?.id, location.pathname]);

  const openNotifications = () => {
    if (profile?.id) localStorage.setItem(`docman_activity_seen_${profile.id}`, new Date().toISOString());
    setUnseenCount(0);
    navigate('/activity');
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[radial-gradient(circle_at_top_left,_rgba(137,173,113,0.14),_transparent_30%),linear-gradient(180deg,#f4f6f0_0%,#edf1e9_100%)] dark:bg-[radial-gradient(circle_at_top_left,_rgba(137,173,113,0.12),_transparent_30%),linear-gradient(180deg,#101a15_0%,#17251f_100%)]">
      <div className="flex min-h-screen w-full overflow-hidden">
        <Sidebar />

        <main className="flex min-h-screen min-w-0 flex-1 flex-col bg-white/80 dark:bg-slate-950/70 md:ml-[300px]">
          <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-slate-200/70 bg-white/90 px-5 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90 md:px-8">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-slate-400">
                <Sparkles size={12} />
                Workspace
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <h1 className="truncate text-xl font-black tracking-tight text-slate-900 dark:text-slate-100 md:text-2xl">
                  {meta.title}
                </h1>
                <span className="hidden rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:bg-brand-950/30 dark:text-brand-300 md:inline-flex">
                  {profile?.role || 'USER'}
                </span>
              </div>
              <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
                {meta.subtitle}
              </p>
            </div>

            {location.pathname !== '/files' && location.pathname !== '/admin' && (
              <form onSubmit={submitSearch} className="hidden flex-1 max-w-xl items-center gap-3 rounded-2xl border border-slate-200 bg-slate-100/90 px-4 py-3 text-slate-400 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 lg:flex">
                <Search size={18} className="shrink-0" />
                <input
                  type="text"
                  placeholder="Search your workspace..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="w-full bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                />
              </form>
            )}

            <button
              type="button"
              onClick={openNotifications}
              title="Notifications and activity"
              aria-label="Open notifications and activity"
              className="relative grid h-12 w-12 place-items-center rounded-full bg-brand-50 text-brand-500 shadow-sm ring-1 ring-brand-100 transition-colors hover:bg-brand-100 dark:bg-brand-950/30 dark:text-brand-300 dark:ring-brand-900/40"
            >
              <Bell size={20} />
              {unseenCount > 0 && (
                <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-950">
                  {unseenCount > 99 ? '99+' : unseenCount}
                </span>
              )}
            </button>

            <Link
              to="/profile"
              className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              title="Profile"
            >
              <UserCircle2 size={30} className="text-slate-400" />
            </Link>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
