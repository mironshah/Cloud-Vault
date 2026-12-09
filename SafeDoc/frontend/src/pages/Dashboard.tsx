import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, api } from '../context/AuthContext';
import {
  FileText,
  Image as ImageIcon,
  Database,
  FileSpreadsheet,
  Upload,
  Search,
  Plus,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { getSharedPeople } from '../utils/sharedDisplay';

export const Dashboard: React.FC = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [recentFiles, setRecentFiles] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const formatBytes = (bytes: number, decimals = 2) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const getCategoryFromExtension = (extension?: string) => {
    const ext = (extension || '').toLowerCase();
    if (['pdf', 'doc', 'docx', 'txt', 'rtf', 'odt'].includes(ext)) return 'Documents';
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'].includes(ext)) return 'Photos';
    if (['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v'].includes(ext)) return 'Videos';
    if (['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac'].includes(ext)) return 'Music';
    return 'Documents';
  };

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        const filesRes = await api.get('/files?limit=20');
        const files = filesRes.data;

        const recent = files.slice(0, 6).map((file: any) => ({
          ...file,
          permissions: [],
        }));

        const pdfFiles = files.filter((f: any) => f.extension === 'pdf');
        const docxFiles = files.filter((f: any) => f.extension === 'docx');
        const csvFiles = files.filter((f: any) => f.extension === 'csv');
        const imgFiles = files.filter((f: any) => ['png', 'jpg', 'jpeg', 'webp'].includes(f.extension));
        const totalStorageUsed = files.reduce((acc: number, f: any) => acc + (Number(f.size) || 0), 0);

        const storageBuckets = files.reduce((acc: Record<string, { files: number; size: number }>, file: any) => {
          const bucket = getCategoryFromExtension(file.extension);
          if (!acc[bucket]) {
            acc[bucket] = { files: 0, size: 0 };
          }
          acc[bucket].files += 1;
          acc[bucket].size += Number(file.size) || 0;
          return acc;
        }, {});

        const chartData = [
          { name: 'PDF', value: pdfFiles.length, size: pdfFiles.reduce((acc: number, f: any) => acc + f.size, 0), color: '#8b5cf6' },
          { name: 'Word', value: docxFiles.length, size: docxFiles.reduce((acc: number, f: any) => acc + f.size, 0), color: '#6366f1' },
          { name: 'CSV', value: csvFiles.length, size: csvFiles.reduce((acc: number, f: any) => acc + f.size, 0), color: '#22c55e' },
          { name: 'Images', value: imgFiles.length, size: imgFiles.reduce((acc: number, f: any) => acc + f.size, 0), color: '#f59e0b' },
        ];

        setStats({
          totalFiles: files.length,
          totalStorageUsed,
          pdfCount: pdfFiles.length,
          docxCount: docxFiles.length,
          csvCount: csvFiles.length,
          imgCount: imgFiles.length,
          storageBuckets,
          chartData,
        });
        setRecentFiles(recent);

      } catch (err) {
        console.error('Dashboard loading failed:', err);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, []);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/files?search=${encodeURIComponent(query)}` : '/files');
  };

  const usagePercent = profile
    ? Math.min(Math.round((profile.storage_used / profile.storage_quota) * 100), 100)
    : 0;

  const statCards = [
    { label: 'PDF Documents', count: stats?.pdfCount || 0, icon: FileText, color: 'bg-rose-50 text-rose-500' },
    { label: 'Word Files', count: stats?.docxCount || 0, icon: Database, color: 'bg-indigo-50 text-indigo-500' },
    { label: 'CSV Datasets', count: stats?.csvCount || 0, icon: FileSpreadsheet, color: 'bg-emerald-50 text-emerald-500' },
    { label: 'Images', count: stats?.imgCount || 0, icon: ImageIcon, color: 'bg-amber-50 text-amber-500' },
  ];

  const storageItems = [
    { label: 'Documents', icon: FileText },
    { label: 'Photos', icon: ImageIcon },
    { label: 'Videos', icon: FileText },
    { label: 'Music', icon: FileText },
  ].map((item) => {
    const bucket = stats?.storageBuckets?.[item.label] || { files: 0, size: 0 };
    return {
      ...item,
      files: `${bucket.files.toLocaleString()} file${bucket.files === 1 ? '' : 's'}`,
      value: formatBytes(bucket.size),
    };
  });

  if (loading) {
    return (
      <div className="p-5 md:p-8">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <div className="h-32 animate-pulse rounded-[28px] bg-slate-200/70 dark:bg-slate-800/60" />
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {[...Array(4)].map((_, idx) => (
                <div key={idx} className="h-28 animate-pulse rounded-[24px] bg-slate-200/70 dark:bg-slate-800/60" />
              ))}
            </div>
            <div className="h-[520px] animate-pulse rounded-[28px] bg-slate-200/70 dark:bg-slate-800/60" />
          </div>
          <div className="h-[860px] animate-pulse rounded-[28px] bg-slate-200/70 dark:bg-slate-800/60" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 md:p-8">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-brand-600 dark:bg-brand-950/30 dark:text-brand-300">
                  <Sparkles size={12} />
                  Workspace overview
                </div>
                <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">
                  My Cloud
                </h2>
                <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
                  Hello, {profile?.full_name || profile?.email}. Here is a clean view of your files, usage, and recent activity.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <form onSubmit={submitSearch} className="flex min-w-[280px] items-center gap-3 rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 text-slate-400 dark:border-slate-800 dark:bg-slate-950">
                  <Search size={18} className="shrink-0" />
                  <input
                    type="text"
                    placeholder="Search your file ..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="w-full bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                  />
                </form>
                <Link to="/files" className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(90deg,#456b4d_0%,#648759_55%,#89ad71_100%)] px-4 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_rgba(72,113,80,0.24)]">
                  <Upload size={16} />
                  Import new file
                </Link>
                <button onClick={() => navigate('/files?create=folder')} className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  <Plus size={16} />
                  Create
                </button>
              </div>
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.label} className="rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(30,41,59,0.06)] dark:border-slate-800 dark:bg-slate-900">
                  <div className={`grid h-11 w-11 place-items-center rounded-2xl ${card.color}`}>
                    <Icon size={18} />
                  </div>
                  <div className="mt-4 text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">
                    {card.count}
                  </div>
                  <div className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                    {card.label}
                  </div>
                </div>
              );
            })}
          </div>

          <section className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">Recently Uploads</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Latest documents in your workspace.</p>
              </div>
              <Link to="/files" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-500 hover:text-brand-600">
                View all <ArrowRight size={16} />
              </Link>
            </div>

            <div className="overflow-hidden rounded-[22px] border border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-[1.3fr_.6fr_.7fr_.8fr] border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:border-slate-800 dark:bg-slate-950">
                <div>Name</div>
                <div>Size</div>
                <div>Shared with</div>
                <div>Last modified</div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {recentFiles.length === 0 ? (
                  <div className="px-5 py-10 text-center text-sm text-slate-400">No files uploaded yet.</div>
                ) : (
                  recentFiles.map((file) => (
                    <div key={file.id} className="grid grid-cols-[1.3fr_.6fr_.7fr_.8fr] items-center gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-950/40">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800">
                          <FileText size={22} />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200" title={file.original_name}>
                            {file.original_name}
                          </div>
                          <div className="text-xs text-slate-400">{file.extension?.toUpperCase()}</div>
                        </div>
                      </div>
                      <div className="text-sm text-slate-500 dark:text-slate-400">{formatBytes(file.size)}</div>
                      <div className="flex items-center gap-1.5">
                        {(() => {
                          const sharedPeople = getSharedPeople(file.permissions || []);

                          if (sharedPeople.length === 0) {
                            return <span className="text-xs text-slate-400">Private</span>;
                          }

                          return (
                            <div className="flex items-center">
                              {sharedPeople.map((person, index) => (
                                <div
                                  key={`${file.id}-${person.label}`}
                                  title={person.label}
                                  className={`relative grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-slate-200 text-[10px] font-bold text-slate-600 shadow-sm transition-transform dark:border-slate-900 dark:bg-slate-700 dark:text-slate-200 ${index === 0 ? '' : '-ml-2'} z-${(index + 1) * 10}`}
                                  style={{ zIndex: sharedPeople.length - index }}
                                >
                                  {person.initials}
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                      <div className="text-sm text-slate-500 dark:text-slate-400">{new Date(file.created_at).toLocaleDateString()}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
            <h3 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">Storage</h3>
            <div className="mt-6 flex flex-col items-center">
              <div className="relative h-48 w-48">
                <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
                  <circle cx="80" cy="80" r="62" stroke="currentColor" strokeWidth="14" fill="none" className="text-slate-200 dark:text-slate-800" />
                  <circle
                    cx="80"
                    cy="80"
                    r="62"
                    stroke="currentColor"
                    strokeWidth="14"
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 62}`}
                    strokeDashoffset={`${2 * Math.PI * 62 * (1 - usagePercent / 100)}`}
                    className="text-brand-500 transition-all duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="text-4xl font-black tracking-tight text-slate-900 dark:text-slate-100">{usagePercent}%</div>
                  <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">Used of {formatBytes(profile?.storage_quota || 0)}</div>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {storageItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.label} className="flex items-center gap-3 rounded-[20px] border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                    <div className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-950/30 dark:text-brand-300">
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{item.label}</div>
                      <div className="text-xs text-slate-400">{item.files}</div>
                    </div>
                    <div className="text-sm font-semibold text-slate-500 dark:text-slate-400">{item.value}</div>
                  </div>
                );
              })}
            </div>
          </section>

        </aside>
      </div>
    </div>
  );
};
