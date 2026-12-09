import React, { useEffect, useState } from 'react';
import { api } from '../context/AuthContext';
import { 
  History, 
  Loader2, 
  Upload, 
  Download, 
  Trash2, 
  Edit3, 
  FolderPlus, 
  Share2, 
  Eye 
} from 'lucide-react';

export const ActivityLogs: React.FC = () => {
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadActivities = async () => {
    setLoading(true);
    try {
      const res = await api.get('/activity?limit=100');
      setActivities(res.data);
    } catch (err) {
      console.error("Failed to load activity logs:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivities();
  }, []);

  useEffect(() => {
    const userId = activities[0]?.user_id;
    if (userId) localStorage.setItem(`docman_activity_seen_${userId}`, new Date().toISOString());
  }, [activities]);

  const getActionIcon = (action: string) => {
    switch (action) {
      case 'UPLOAD': return <Upload size={16} className="text-emerald-500" />;
      case 'DOWNLOAD': return <Download size={16} className="text-blue-500" />;
      case 'DELETE': return <Trash2 size={16} className="text-rose-500" />;
      case 'RENAME': return <Edit3 size={16} className="text-amber-500" />;
      case 'MOVE': return <FolderPlus size={16} className="text-purple-500" />;
      case 'SHARE': 
      case 'UNSHARE': return <Share2 size={16} className="text-sky-500" />;
      default: return <Eye size={16} className="text-slate-500" />;
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-5 md:p-8">
      <section className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-brand-600 dark:bg-brand-950/30 dark:text-brand-300">
          <History size={12} />
          Workspace
        </div>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">Activity Logs</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Audit timeline of security actions and access operations performed on your storage files.</p>
      </section>

      {/* Timeline Panel */}
      <div className="overflow-hidden rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex justify-center items-center py-20 text-slate-400">
            <Loader2 className="animate-spin text-brand-500 mr-2" size={24} />
            <span>Scanning logs...</span>
          </div>
        ) : activities.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center text-slate-400">
            <div className="mb-3 rounded-full bg-brand-50 p-4 text-brand-400 dark:bg-brand-950/20 dark:text-brand-300">
              <History size={36} />
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-slate-200">No events logged</h3>
            <p className="text-xs text-slate-400 mt-1">Audit events will automatically register here as you upload and access documents.</p>
          </div>
        ) : (
          <div className="space-y-6 relative before:absolute before:left-5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-100 dark:before:bg-slate-800">
            {activities.map((act) => (
              <div key={act.id} className="flex gap-4 items-start relative pl-10 animate-fade-in">
                {/* Icon marker */}
                <div className="absolute left-0 top-1 flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                  {getActionIcon(act.action)}
                </div>

                <div className="flex-1 rounded-[24px] border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <span>{act.action}</span>
                      {act.ip_address && (
                        <>
                          <span>•</span>
                          <span className="normal-case font-normal text-slate-400">IP: {act.ip_address}</span>
                        </>
                      )}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(act.created_at).toLocaleString()}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {act.action === 'UPLOAD' && 'Uploaded '}
                    {act.action === 'DOWNLOAD' && 'Downloaded '}
                    {act.action === 'DELETE' && 'Deleted '}
                    {act.action === 'RENAME' && 'Renamed '}
                    {act.action === 'MOVE' && 'Moved '}
                    {act.action === 'SHARE' && 'Shared '}
                    {act.action === 'UNSHARE' && 'Revoked share on '}
                    {act.action === 'VIEW' && 'Viewed '}
                    
                    {act.original_name ? (
                      <span className="text-slate-500 font-bold">"{act.original_name}"</span>
                    ) : (
                      <span className="text-slate-400 italic">unnamed file or folder</span>
                    )}
                  </p>
                  
                  {act.user_agent && (
                    <div className="text-[10px] text-slate-400/80 mt-1.5 truncate max-w-lg" title={act.user_agent}>
                      Agent: {act.user_agent}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};
