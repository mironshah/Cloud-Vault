import React, { useEffect, useState } from 'react';
import { api } from '../context/AuthContext';
import { 
  ShieldAlert, 
  Users, 
  FileText, 
  CheckCircle,
  XCircle,
  Play,
  Loader2,
  Search,
  Trash2,
  RefreshCw,
  Clock,
  Edit2
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  Cell
} from 'recharts';

export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'files' | 'jobs' | 'activity'>('overview');
  const [loading, setLoading] = useState(true);
  const [systemStats, setSystemStats] = useState<any>(null);
  
  // Data lists
  const [usersList, setUsersList] = useState<any[]>([]);
  const [filesList, setFilesList] = useState<any[]>([]);
  const [jobsList, setJobsList] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Search filter
  const [userSearch, setUserSearch] = useState('');
  const [fileSearch, setFileSearch] = useState('');

  // Modal control
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [newQuotaGB, setNewQuotaGB] = useState<number>(1);
  const [newRole, setNewRole] = useState<'USER' | 'ADMIN'>('USER');
  const [deleteFileId, setDeleteFileId] = useState<string | null>(null);

  const formatBytes = (bytes: number, decimals = 2) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const loadOverviewStats = async () => {
    try {
      const res = await api.get('/admin/statistics');
      setSystemStats(res.data);
    } catch (err) {
      console.error("Failed to load admin stats:", err);
    }
  };

  const loadUsers = async () => {
    try {
      const res = await api.get(`/admin/users?search=${userSearch}`);
      setUsersList(res.data);
    } catch (err) {
      console.error("Failed to load admin users:", err);
    }
  };

  const loadFiles = async () => {
    try {
      const res = await api.get(`/admin/files?search=${fileSearch}`);
      setFilesList(res.data);
    } catch (err) {
      console.error("Failed to load admin files:", err);
    }
  };

  const loadJobs = async () => {
    try {
      const res = await api.get('/admin/jobs');
      setJobsList(res.data);
    } catch (err) {
      console.error("Failed to load background jobs:", err);
    }
  };

  const loadAuditLogs = async () => {
    try {
      const res = await api.get('/admin/activity?limit=100');
      setAuditLogs(res.data);
    } catch (err) {
      console.error("Failed to load admin activities:", err);
    }
  };

  const loadTabContent = async () => {
    setLoading(true);
    if (activeTab === 'overview') {
      await loadOverviewStats();
    } else if (activeTab === 'users') {
      await loadUsers();
    } else if (activeTab === 'files') {
      await loadFiles();
    } else if (activeTab === 'jobs') {
      await loadJobs();
    } else if (activeTab === 'activity') {
      await loadAuditLogs();
    }
    setLoading(false);
  };

  useEffect(() => {
    loadTabContent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Handle live searches
  useEffect(() => {
    if (activeTab === 'users') loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userSearch]);

  useEffect(() => {
    if (activeTab === 'files') loadFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileSearch]);

  // Quota Edit Save
  const handleSaveUserProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      // 1 GB is 1073741824 bytes
      const quotaBytes = Math.round(newQuotaGB * 1073741824);
      await api.patch(`/admin/users/${editingUser.id}`, {
        storage_quota: quotaBytes
      });
      await api.patch(`/admin/users/${editingUser.id}`, {
        role: newRole
      });
      setEditingUser(null);
      loadUsers();
    } catch (err) {
      console.error("Failed to update profile details:", err);
    }
  };

  // Toggle user state (Block/Unblock)
  const handleToggleUserStatus = async (user: any) => {
    try {
      await api.patch(`/admin/users/${user.id}`, {
        is_active: !user.is_active
      });
      loadUsers();
    } catch (err) {
      console.error("Status toggle failed:", err);
    }
  };

  // Delete user file
  const handleDeleteFile = async (fileId: string) => {
    try {
      await api.delete(`/files/${fileId}`);
      loadFiles();
    } catch (err) {
      console.error("Admin delete failed:", err);
    }
  };

  // Retry processing job
  const handleRetryJob = async (jobId: string) => {
    try {
      await api.post(`/admin/jobs/${jobId}/retry`);
      loadJobs();
    } catch (err) {
      console.error("Retry trigger failed:", err);
    }
  };

  const chartData = systemStats ? [
    { name: 'Total Users', value: systemStats.total_users, color: '#60A5FA' },
    { name: 'Total Files', value: systemStats.total_files, color: '#34D399' },
    { name: 'Failed Jobs', value: systemStats.failed_jobs_count, color: '#F87171' }
  ] : [];

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-5 md:p-8">
      <section className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-brand-600 dark:bg-brand-950/30 dark:text-brand-300">
          <ShieldAlert size={12} />
          Workspace
        </div>
        <div className="mt-3 flex items-center space-x-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[linear-gradient(90deg,#456b4d_0%,#648759_55%,#89ad71_100%)] text-white shadow-[0_18px_40px_rgba(72,113,80,0.24)]">
            <ShieldAlert size={26} />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">Admin Console</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Control permissions, monitor background queue workers, and audit activities.</p>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-slate-200 pb-px dark:border-slate-800">
        {[
          { id: 'overview', label: 'System Overview', icon: ShieldAlert },
          { id: 'users', label: 'User Quotas', icon: Users },
          { id: 'files', label: 'File Inventory', icon: FileText },
          { id: 'jobs', label: 'Worker Queue', icon: RefreshCw },
          { id: 'activity', label: 'System Audits', icon: Clock },
        ].map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 rounded-t-2xl border-b-2 px-4 py-2.5 text-xs font-semibold transition-all whitespace-nowrap
                ${activeTab === tab.id 
                  ? 'border-brand-500 text-brand-600 dark:text-brand-400' 
                  : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Screen Contents */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <Loader2 className="animate-spin text-brand-500 mb-2" size={28} />
          <span className="text-xs font-semibold">Gathering audit details...</span>
        </div>
      ) : (
        <div className="space-y-6">
          
          {/* OVERVIEW PANEL */}
          {activeTab === 'overview' && systemStats && (
            <div className="space-y-6 animate-fade-in">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                
                <div className="rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(30,41,59,0.06)] dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-slate-400 text-xs font-medium">Total Users</div>
                  <div className="text-2xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">{systemStats.total_users}</div>
                </div>

                <div className="rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(30,41,59,0.06)] dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-slate-400 text-xs font-medium">Active Files</div>
                  <div className="text-2xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">{systemStats.total_files}</div>
                </div>

                <div className="rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(30,41,59,0.06)] dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-slate-400 text-xs font-medium">Storage Allocation</div>
                  <div className="text-2xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">{formatBytes(systemStats.total_storage_used)}</div>
                </div>

                <div className="rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(30,41,59,0.06)] dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-slate-400 text-xs font-medium">Today's Traffic</div>
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-1.5 flex flex-col">
                    <span>{systemStats.uploads_today} Uploads</span>
                    <span>{systemStats.downloads_today} Downloads</span>
                  </div>
                </div>

                <div className="rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(30,41,59,0.06)] dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-slate-400 text-xs font-medium">Failed Worker Jobs</div>
                  <div className="text-2xl font-extrabold text-rose-500 mt-1">{systemStats.failed_jobs_count}</div>
                </div>

              </div>

              {/* Bar Chart Visualization */}
              <div className="rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4">System Quantities Breakdown</h3>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" stroke="#888888" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke="#888888" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip cursor={{ fill: 'rgba(0,0,0,0.01)' }} />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={50}>
                        {chartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* USERS MANAGER */}
          {activeTab === 'users' && (
            <div className="space-y-4 animate-fade-in">
              <div className="relative w-full max-w-sm">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Search user profile accounts..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-xs focus:outline-none dark:text-slate-100"
                />
              </div>

              <div className="overflow-x-auto rounded-[30px] border border-slate-200/80 bg-white shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-150 dark:border-slate-800 text-slate-400 font-bold uppercase bg-slate-50/50 dark:bg-slate-950/20">
                      <th className="px-5 py-3">Email Address</th>
                      <th className="px-5 py-3">Full Name</th>
                      <th className="px-5 py-3">Role</th>
                      <th className="px-5 py-3">Storage Allocation</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Settings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {usersList.map(user => (
                      <tr key={user.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-950/10">
                        <td className="px-5 py-3 font-semibold text-slate-700 dark:text-slate-300">{user.email}</td>
                        <td className="px-5 py-3 text-slate-500">{user.full_name || '-'}</td>
                        <td className="px-5 py-3">
                          <span className={`px-2 py-0.5 rounded font-semibold text-[10px] 
                            ${user.role === 'ADMIN' ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/20 dark:text-indigo-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-850 dark:text-slate-400'}`}
                          >
                            {user.role}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-slate-500 font-medium">
                          {formatBytes(user.storage_used)} / {formatBytes(user.storage_quota)}
                        </td>
                        <td className="px-5 py-3">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] uppercase
                            ${user.is_active ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20' : 'bg-rose-50 text-rose-600 dark:bg-rose-950/20'}`}
                          >
                            {user.is_active ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right space-x-2">
                          <button 
                            onClick={() => { setEditingUser(user); setNewQuotaGB(user.storage_quota / 1073741824); setNewRole(user.role); }}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-500"
                            title="Edit User Settings"
                          >
                            <Edit2 size={13} />
                          </button>
                          
                          <button 
                            onClick={() => handleToggleUserStatus(user)}
                            className={`px-2 py-1 rounded text-[10px] font-bold shadow-sm border
                              ${user.is_active 
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-600 border-rose-150' 
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border-emerald-150'}`}
                          >
                            {user.is_active ? 'Disable' : 'Enable'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* FILE INVENTORY */}
          {activeTab === 'files' && (
            <div className="space-y-4 animate-fade-in">
              <div className="relative w-full max-w-sm">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Search file inventory..."
                  value={fileSearch}
                  onChange={(e) => setFileSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl text-xs focus:outline-none dark:text-slate-100"
                />
              </div>

              <div className="overflow-x-auto rounded-[30px] border border-slate-200/80 bg-white shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-150 dark:border-slate-800 text-slate-400 font-bold uppercase bg-slate-50/50 dark:bg-slate-950/20">
                      <th className="px-5 py-3">File ID / Path</th>
                      <th className="px-5 py-3">Filename</th>
                      <th className="px-5 py-3">Owner UUID</th>
                      <th className="px-5 py-3">Size</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {filesList.map(file => (
                      <tr key={file.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-950/10">
                        <td className="px-5 py-3 text-slate-400 font-mono select-all truncate max-w-[120px]" title={file.id}>{file.id}</td>
                        <td className="px-5 py-3 font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[200px]" title={file.original_name}>{file.original_name}</td>
                        <td className="px-5 py-3 text-slate-400 font-mono truncate max-w-[120px]" title={file.owner_id}>{file.owner_id}</td>
                        <td className="px-5 py-3 text-slate-500 font-medium">{formatBytes(file.size)}</td>
                        <td className="px-5 py-3">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] uppercase
                            ${file.processing_status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-600' : 
                              file.processing_status === 'FAILED' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'}`}
                          >
                            {file.processing_status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button 
                            onClick={() => setDeleteFileId(file.id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                            title="Force soft delete file"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* WORKER QUEUE MONITOR */}
          {activeTab === 'jobs' && (
            <div className="space-y-4 animate-fade-in">
              <div className="overflow-x-auto rounded-[30px] border border-slate-200/80 bg-white shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-150 dark:border-slate-800 text-slate-400 font-bold uppercase bg-slate-50/50 dark:bg-slate-950/20">
                      <th className="px-5 py-3">Task ID</th>
                      <th className="px-5 py-3">File</th>
                      <th className="px-5 py-3">Job Type</th>
                      <th className="px-5 py-3">Attempts</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Diagnostic Error</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {jobsList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-10 text-slate-400 italic">No background tasks registered yet.</td>
                      </tr>
                    ) : (
                      jobsList.map(job => (
                        <tr key={job.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-950/10">
                          <td className="px-5 py-3 font-mono text-slate-400 truncate max-w-[120px]">{job.id}</td>
                          <td className="px-5 py-3 font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
                            {job.files?.original_name || job.file_id}
                          </td>
                          <td className="px-5 py-3 font-medium text-slate-500">{job.job_type}</td>
                          <td className="px-5 py-3 font-semibold">{job.attempts}</td>
                          <td className="px-5 py-3">
                            <span className={`px-2 py-0.5 rounded font-bold text-[9px] uppercase flex items-center gap-1.5 w-fit
                              ${job.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-600' : 
                                job.status === 'FAILED' ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'}`}
                            >
                              {job.status === 'COMPLETED' && <CheckCircle size={10} />}
                              {job.status === 'FAILED' && <XCircle size={10} />}
                              {job.status === 'RUNNING' && <Loader2 size={10} className="animate-spin" />}
                              <span>{job.status}</span>
                            </span>
                          </td>
                          <td className="px-5 py-3 text-rose-500 font-mono text-[10px] max-w-[160px] truncate" title={job.error_message}>
                            {job.error_message || '-'}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {job.status === 'FAILED' && (
                              <button 
                                onClick={() => handleRetryJob(job.id)}
                                className="px-2 py-1 bg-brand-50 hover:bg-brand-100 text-brand-600 dark:bg-brand-950/20 dark:text-brand-400 rounded text-[10px] font-bold border border-brand-200 dark:border-brand-900 inline-flex items-center gap-1"
                              >
                                <Play size={8} />
                                <span>Retry</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* AUDIT LOG TIMELINE */}
          {activeTab === 'activity' && (
            <div className="rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 space-y-4 animate-fade-in">
              <div className="space-y-4 relative before:absolute before:left-4 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-100 dark:before:bg-slate-800">
                {auditLogs.map(log => (
                  <div key={log.id} className="relative pl-8 flex gap-3 text-xs">
                    <div className="absolute left-1.5 top-1 w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700"></div>
                    <div className="flex-1 bg-slate-50/50 dark:bg-slate-950/20 p-3 rounded-xl border border-slate-100 dark:border-slate-900">
                      <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        <span>{log.action}</span>
                        <span>{new Date(log.created_at).toLocaleString()}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">
                        User <span className="font-semibold">{log.user_id}</span> triggered {log.action.toLowerCase()}{' '}
                        {log.original_name && <span className="font-bold">"{log.original_name}"</span>}
                      </p>
                      {log.ip_address && <span className="text-[10px] text-slate-400/80 mt-1 block">Client Address: {log.ip_address}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      {/* --- EDIT QUOTA / PROFILE MODAL --- */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveUserProfile} className="w-full max-w-sm rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.18)] dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-bold text-slate-800 dark:text-slate-200 mb-4 truncate">Edit {editingUser.email}</h3>
            
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Storage Quota (GB)</label>
                <input 
                  type="number" 
                  step="0.1"
                  min="0.1"
                  max="100"
                  value={newQuotaGB}
                  onChange={(e) => setNewQuotaGB(parseFloat(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-xl text-sm focus:outline-none dark:text-slate-100"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Account Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-xl text-sm focus:outline-none dark:text-slate-100"
                >
                  <option value="USER">User</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 mt-6">
              <button 
                type="button" 
                onClick={() => setEditingUser(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button 
                type="submit"
                className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-lg shadow-md"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteFileId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.24)] dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-lg font-black tracking-tight text-slate-800 dark:text-slate-200">Delete file?</h3>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">This file will be permanently deleted from the workspace.</p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteFileId(null)} className="rounded-2xl px-4 py-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
              <button type="button" onClick={() => { const fileId = deleteFileId; setDeleteFileId(null); handleDeleteFile(fileId); }} className="rounded-2xl bg-rose-500 px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-rose-600">Delete File</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
