import React, { useEffect, useState } from 'react';
import { api } from '../context/AuthContext';
import { 
  FileText, 
  Image as ImageIcon, 
  Layers, 
  FileSpreadsheet, 
  Download,
  Eye,
  Loader2,
  Share2
} from 'lucide-react';

export const Shared: React.FC = () => {
  const [sharedFiles, setSharedFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const formatBytes = (bytes: number, decimals = 2) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const getFileIcon = (ext: string) => {
    switch (ext) {
      case 'pdf': return <FileText className="text-rose-500" />;
      case 'csv': return <FileSpreadsheet className="text-emerald-500" />;
      case 'docx': return <Layers className="text-blue-500" />;
      case 'png':
      case 'jpg':
      case 'jpeg':
      case 'webp': return <ImageIcon className="text-amber-500" />;
      default: return <FileText className="text-slate-500" />;
    }
  };

  const loadSharedFiles = async () => {
    setLoading(true);
    try {
      const res = await api.get('/files?file_type=Shared');
      setSharedFiles(res.data);
    } catch (err) {
      console.error("Failed to load shared files:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSharedFiles();
  }, []);

  const handleDownload = async (file: any) => {
    try {
      const res = await api.post(`/downloads/${file.id}/download-url`);
      const downloadUrl = res.data.download_url;
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = file.original_name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error("Download failed:", err);
    }
  };

  const handleView = async (file: any) => {
    try {
      const res = await api.get(`/downloads/${file.id}/view-url`);
      window.open(res.data.view_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      console.error("File view failed:", err);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-5 md:p-8">
      <section className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-brand-600 dark:bg-brand-950/30 dark:text-brand-300">
          <Share2 size={12} />
          Workspace
        </div>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">Shared With Me</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Files shared with your account by other collaborators.</p>
      </section>

      {/* Main Container */}
      <div className="flex flex-col overflow-hidden rounded-[30px] border border-slate-200/80 bg-white shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex justify-center items-center py-20 text-slate-400">
            <Loader2 className="animate-spin text-brand-500 mr-2" size={24} />
            <span>Scanning shares...</span>
          </div>
        ) : sharedFiles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="mb-4 rounded-full bg-brand-50 p-4 text-brand-400 dark:bg-brand-950/20 dark:text-brand-300">
              <Share2 size={40} />
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-slate-200">No shared documents</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">Files that collaborators share with you will appear here.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-150 dark:border-slate-800 text-slate-400 text-xs font-semibold tracking-wider uppercase bg-slate-50/50 dark:bg-slate-950/20">
                <th className="px-6 py-4">Name</th>
                <th className="px-6 py-4">Size</th>
                <th className="px-6 py-4">Uploaded At</th>
                <th className="px-6 py-4">Owner ID</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-sm">
              {sharedFiles.map(file => (
                <tr key={file.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-950/10">
                  <td className="px-6 py-4 flex items-center space-x-3">
                    {getFileIcon(file.extension)}
                    <span className="font-semibold text-slate-700 dark:text-slate-300 truncate" title={file.original_name}>
                      {file.original_name}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-slate-500 font-medium">{formatBytes(file.size)}</td>
                  <td className="px-6 py-4 text-slate-400">{new Date(file.created_at).toLocaleDateString()}</td>
                  <td className="px-6 py-4 text-slate-400 truncate max-w-[180px]" title={file.owner_name || file.owner_id}>
                    {file.owner_name || file.owner_id}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => handleView(file)}
                        className="inline-flex items-center gap-1.5 rounded-2xl bg-brand-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-600"
                      >
                        <Eye size={14} />
                        <span>View</span>
                      </button>
                      <button
                        onClick={() => handleDownload(file)}
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <Download size={14} />
                        <span>Download</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

    </div>
  );
};
