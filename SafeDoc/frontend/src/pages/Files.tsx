import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import * as mammoth from 'mammoth';
import { useAuth, api } from '../context/AuthContext';
import { 
  Folder, 
  FileText, 
  Image as ImageIcon, 
  FileSpreadsheet, 
  FolderPlus, 
  Upload, 
  MoreVertical, 
  Download, 
  Edit3, 
  Trash2, 
  ArrowUp,
  Share2, 
  Search,
  ChevronRight,
  Loader2,
  X,
  Plus,
  Layers
} from 'lucide-react';

export const Files: React.FC = () => {
  const { profile, refreshProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Lists
  const [files, setFiles] = useState<any[]>([]);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const [folders, setFolders] = useState<any[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<any[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);

  // States
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [fileType, setFileType] = useState('All');
  const [sortBy] = useState('created_at');
  const [order] = useState('desc');

  // Modals / Control panels
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [actionMenuPosition, setActionMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const [selectedFile, setSelectedFile] = useState<any | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [docxHtml, setDocxHtml] = useState<string | null>(null);
  
  // CSV Preview & Details panel
  const [csvPreview, setCsvPreview] = useState<any | null>(null);
  const [loadingCsv, setLoadingCsv] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  
  // Share Modal
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareEmail, setShareEmail] = useState('');
  const [shareRole, setShareRole] = useState('VIEWER');
  const [sharePermissions, setSharePermissions] = useState<any[]>([]);
  const [sharingError, setSharingError] = useState<string | null>(null);
  const [sharingSuccess, setSharingSuccess] = useState<string | null>(null);

  // Move Modal
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string>('null');
  const [moveError, setMoveError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; confirmLabel: string; onConfirm: () => void } | null>(null);

  // Rename modal
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [renameName, setRenameName] = useState('');

  // Upload Management
  const [uploadQueue, setUploadQueue] = useState<any[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);

  const toggleActionMenu = (event: React.MouseEvent<HTMLButtonElement>, id: string) => {
    if (activeMenuId === id) {
      setActiveMenuId(null);
      setActionMenuPosition(null);
      return;
    }

    const buttonRect = event.currentTarget.getBoundingClientRect();
    const menuHeight = 210;
    const menuWidth = 160;
    const top = buttonRect.bottom + menuHeight <= window.innerHeight - 8
      ? buttonRect.bottom + 4
      : buttonRect.top - menuHeight - 4;
    const left = Math.max(8, Math.min(buttonRect.right - menuWidth, window.innerWidth - menuWidth - 8));
    setActiveMenuId(id);
    setActionMenuPosition({ top, left });
  };

  // Format Helper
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

  const renderFileThumbnail = (file: any, variant: 'row' | 'card' = 'row') => {
    const extension = file.extension?.toLowerCase() || '';
    const isCard = variant === 'card';

    if (thumbnailUrls[file.id]) {
      return (
        <img
          src={thumbnailUrls[file.id]}
          alt={`${file.original_name} thumbnail`}
          className={isCard ? 'h-full w-full rounded-[20px] object-cover' : 'h-10 w-10 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-800'}
          onError={() => setThumbnailUrls((current) => {
            const next = { ...current };
            delete next[file.id];
            return next;
          })}
        />
      );
    }

    return (
      <div className={isCard ? 'flex h-full w-full flex-col items-center justify-center rounded-[20px] border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950' : 'flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950'}>
        <div className={isCard ? 'scale-125' : ''}>{getFileIcon(extension)}</div>
        <span className={`mt-0.5 font-bold uppercase text-slate-400 ${isCard ? 'text-[9px]' : 'text-[8px]'}`}>{extension || 'file'}</span>
      </div>
    );
  };

  const matchesSelectedFileType = (file: any) => {
    if (fileType === 'All') return true;
    if (fileType === 'Folders') return false;

    const extension = (file.extension || '').toLowerCase();

    switch (fileType) {
      case 'PDF':
        return extension === 'pdf';
      case 'DOCX':
        return extension === 'docx';
      case 'CSV':
        return extension === 'csv';
      case 'Images':
        return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg'].includes(extension);
      case 'Shared':
        return file.owner_id !== profile?.id;
      default:
        return true;
    }
  };

  const isFoldersTab = fileType === 'Folders';
  const isAllTab = fileType === 'All';

  // Fetch Directory Items
  const loadDirectory = async () => {
    setLoading(true);
    try {
      const folderParam = currentFolderId ? currentFolderId : 'null';
      
      // Fetch Folders
      const foldersRes = await api.get(`/folders?parent_id=${folderParam}&search=${search}`);
      setFolders(foldersRes.data);

      // Fetch Files
      const fileTypeFilter = fileType !== 'All' ? `&file_type=${fileType}` : '';
      const filesRes = await api.get(`/files?folder_id=${folderParam}&search=${search}&sort_by=${sortBy}&order=${order}${fileTypeFilter}`);
      const loadedFiles = filesRes.data.filter(matchesSelectedFileType);
      setFiles(loadedFiles);

      const imageFiles = loadedFiles.filter((file: any) => ['jpg', 'jpeg', 'png', 'webp'].includes(file.extension?.toLowerCase()));
      const thumbnailEntries = await Promise.all(imageFiles.map(async (file: any) => {
        try {
          const thumbnailRes = await api.get(`/files/${file.id}/thumbnail-url`);
          return [file.id, thumbnailRes.data.thumbnail_url] as const;
        } catch {
          return null;
        }
      }));
      setThumbnailUrls(Object.fromEntries(thumbnailEntries.filter((entry): entry is readonly [string, string] => entry !== null)));
    } catch (err) {
      console.error("Failed to load directories:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDirectory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFolderId, search, fileType, sortBy, order]);

  useEffect(() => {
    if (searchParams.get('create') !== 'folder') return;

    setIsFolderModalOpen(true);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('create');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const closeActionMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (actionMenuRef.current?.contains(target) || target.closest('[data-action-menu-trigger]')) return;
      setActiveMenuId(null);
      setActionMenuPosition(null);
    };
    const closeActionMenuWithEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveMenuId(null);
        setActionMenuPosition(null);
      }
    };

    document.addEventListener('mousedown', closeActionMenu);
    document.addEventListener('keydown', closeActionMenuWithEscape);
    return () => {
      document.removeEventListener('mousedown', closeActionMenu);
      document.removeEventListener('keydown', closeActionMenuWithEscape);
    };
  }, []);

  // Navigate folder helper
  const navigateToFolder = (folder: any) => {
    if (folder === null) {
      setCurrentFolderId(null);
      setBreadcrumbs([]);
    } else {
      setCurrentFolderId(folder.id);
      // Check if folder is already in breadcrumbs
      const idx = breadcrumbs.findIndex(b => b.id === folder.id);
      if (idx !== -1) {
        setBreadcrumbs(breadcrumbs.slice(0, idx + 1));
      } else {
        setBreadcrumbs([...breadcrumbs, folder]);
      }
    }
  };

  const navigateUp = () => {
    if (breadcrumbs.length === 0) return;
    if (breadcrumbs.length === 1) {
      navigateToFolder(null);
    } else {
      navigateToFolder(breadcrumbs[breadcrumbs.length - 2]);
    }
  };

  // Create folder
  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await api.post('/folders', {
        name: newFolderName.trim(),
        parent_id: currentFolderId
      });
      setNewFolderName('');
      setIsFolderModalOpen(false);
      loadDirectory();
    } catch (err) {
      console.error("Folder creation failed:", err);
    }
  };

  // Download File (Get Signed URL, then trigger client download)
  const handleDownload = async (file: any) => {
    try {
      const res = await api.post(`/downloads/${file.id}/download-url`);
      const downloadUrl = res.data.download_url;
      const downloadName = res.data.download_name || `Cloud_Vault_${file.original_name}`;
      
      // Open in new window or force trigger download
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error("Download failed:", err);
    }
  };

  // CSV Preview Fetch
  const handleCSVPreview = async (file: any) => {
    setSelectedFile(file);
    setLoadingCsv(true);
    setCsvPreview(null);
    setCsvError(null);
    try {
      const res = await api.get(`/files/${file.id}/csv-metadata`);
      setCsvPreview(res.data);
    } catch (err: any) {
      setCsvError(err.response?.data?.detail || "Could not retrieve CSV preview details.");
    } finally {
      setLoadingCsv(false);
    }
  };

  const handleFilePreview = async (file: any) => {
    setSelectedFile(file);
    setPreviewUrl(null);
    setDocxHtml(null);
    setPreviewError(null);
    setLoadingPreview(true);
    try {
      const res = await api.get(`/downloads/${file.id}/view-url`);
      setPreviewUrl(res.data.view_url);
      if (file.extension?.toLowerCase() === 'docx') {
        const fileResponse = await fetch(res.data.view_url);
        if (!fileResponse.ok) throw new Error('Could not read the DOCX file.');
        const arrayBuffer = await fileResponse.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        setDocxHtml(result.value);
      }
    } catch (err: any) {
      setPreviewError(err.response?.data?.detail || 'Could not load this file preview.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const clearFilePreviewState = () => {
    setPreviewUrl(null);
    setDocxHtml(null);
    setPreviewError(null);
    setCsvPreview(null);
    setCsvError(null);
  };

  const closePreview = () => {
    setSelectedFile(null);
    clearFilePreviewState();
  };

  // File Upload Handlers
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    const filesArray = Array.from(selectedFiles);

    const newQueueItems = filesArray.map((f) => ({
      id: Math.random().toString(),
      name: f.name,
      size: f.size,
      progress: 0,
      status: 'Uploading',
      fileObject: f,
    }));

    setUploadQueue((prev) => [...prev, ...newQueueItems]);

    event.target.value = '';

    // Process uploads sequentially or in parallel
    let anyIssues = false;
    for (const item of newQueueItems) {
      const formData = new FormData();
      formData.append('file', item.fileObject);
      if (currentFolderId) {
        formData.append('folder_id', currentFolderId);
      }

      try {
        await api.post('/files/upload', formData, {
          onUploadProgress: (progressEvent) => {
            const percentCompleted = Math.round((progressEvent.loaded * 100) / (progressEvent.total || 1));
            setUploadQueue(prev => prev.map(q => q.id === item.id ? { ...q, progress: percentCompleted } : q));
          }
        });

        setUploadQueue(prev => prev.map(q => q.id === item.id ? { ...q, status: 'Completed', progress: 100 } : q));
      } catch (err: any) {
        anyIssues = true;
        const errorDetail = err.response?.data?.detail;
        
        // Handle Duplicate check bypass conflict
        if (err.response?.status === 409 && errorDetail?.status === 'duplicate') {
          // Prompt user in queue
          setUploadQueue(prev => prev.map(q => q.id === item.id ? { 
            ...q, 
            status: 'Duplicate', 
            progress: 100, 
            existingFile: errorDetail.existing_file 
          } : q));
        } else {
          setUploadQueue(prev => prev.map(q => q.id === item.id ? { 
            ...q, 
            status: 'Failed', 
            error: typeof errorDetail === 'string' ? errorDetail : (err.message || 'Upload rejected.')
          } : q));
        }
      }
    }
    loadDirectory();
    refreshProfile();

    // Automatically close the upload modal after 1.2s if all files succeeded
    if (!anyIssues) {
      setTimeout(() => {
        setIsUploadOpen(false);
        setUploadQueue([]);
      }, 1200);
    }
  };

  // Upload Duplicate Bypassing
  const handleForceUpload = async (queueItem: any) => {
    const formData = new FormData();
    formData.append('file', queueItem.fileObject);
    formData.append('force', 'true');
    if (currentFolderId) {
      formData.append('folder_id', currentFolderId);
    }

    setUploadQueue(prev => prev.map(q => q.id === queueItem.id ? { ...q, status: 'Uploading', progress: 50 } : q));
    
    try {
      await api.post('/files/upload', formData, {
      });
      setUploadQueue(prev => {
        const updated = prev.map(q => q.id === queueItem.id ? { ...q, status: 'Completed', progress: 100 } : q);
        // If all items in queue are completed or no failed/duplicate remains, close modal
        const hasActiveIssues = updated.some(q => q.status === 'Failed' || q.status === 'Duplicate' || q.status === 'Uploading');
        if (!hasActiveIssues) {
          setTimeout(() => {
            setIsUploadOpen(false);
            setUploadQueue([]);
          }, 1200);
        }
        return updated;
      });
    } catch (err: any) {
      setUploadQueue(prev => prev.map(q => q.id === queueItem.id ? { 
        ...q, 
        status: 'Failed', 
        error: typeof err.response?.data?.detail === 'string' ? err.response.data.detail : (err.message || 'Upload bypass failed.')
      } : q));
    }
    loadDirectory();
    refreshProfile();
  };

  // Share Access Setup
  const openShareModal = async (file: any) => {
    setSelectedFile(file);
    setIsShareModalOpen(true);
    setShareEmail('');
    setSharingError(null);
    setSharingSuccess(null);
    try {
      const res = await api.get(`/files/${file.id}/permissions`);
      setSharePermissions(res.data);
    } catch (err) {
      setSharePermissions([]);
    }
  };

  const handleShareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !shareEmail.trim()) return;
    setSharingError(null);
    setSharingSuccess(null);

    try {
      const res = await api.post(`/files/${selectedFile.id}/permissions`, {
        email: shareEmail.trim(),
        permission: shareRole,
      });
      setSharePermissions((prev) => [...prev, res.data]);
      setShareEmail('');
      setSharingSuccess('Document access shared successfully!');
    } catch (err: any) {
      setSharingError(err.response?.data?.detail || 'Failed to share file access.');
    }
  };

  const handleRevokeShare = async (userId: string) => {
    if (!selectedFile) return;

    try {
      await api.delete(`/files/${selectedFile.id}/permissions/${userId}`);
      setSharePermissions((prev) => prev.filter((p) => p.user_id !== userId));
      setSharingSuccess('Sharing access revoked.');
    } catch (err) {
      setSharingError('Could not revoke sharing access.');
    }
  };

  // Move Actions
  const openMoveModal = (file: any) => {
    setSelectedFile(file);
    setIsMoveModalOpen(true);
    setMoveTargetFolderId('null');
    setMoveError(null);
  };

  const handleMoveSubmit = async () => {
    if (!selectedFile) return;

    try {
      const tid = moveTargetFolderId === 'null' ? null : moveTargetFolderId;
      await api.patch(`/files/${selectedFile.id}/move`, { folder_id: tid });
      setIsMoveModalOpen(false);
      loadDirectory();
    } catch (err: any) {
      setMoveError(err.response?.data?.detail || 'Move failed. Please try again.');
    }
  };

  // Delete Action
  const handleDeleteFile = async (file: any) => {
    try {
      await api.delete(`/files/${file.id}`);
      loadDirectory();
      refreshProfile();
    } catch (err) {
      console.error("Delete failed:", err);
    }
  };

  // Rename File Actions
  const openRenameModal = (file: any) => {
    setSelectedFile(file);
    setIsRenameModalOpen(true);
    setRenameName(file.original_name);
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !renameName.trim()) return;

    try {
      await api.patch(`/files/${selectedFile.id}`, { new_name: renameName.trim() });
      setIsRenameModalOpen(false);
      loadDirectory();
    } catch (err) {
      console.error('Rename failed:', err);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-[1600px] flex-col space-y-6 p-5 md:p-8">

      <section className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-brand-600 dark:bg-brand-950/30 dark:text-brand-300">
              <Layers size={12} />
              Workspace
            </div>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">My Files</h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Organize, upload, and move documents inside your workspace.</p>
            {/* Breadcrumbs with File-Explorer style Up Arrow */}
            <div className="mt-3 flex items-center space-x-2 text-sm text-slate-500 dark:text-slate-400">
            {currentFolderId && (
              <button 
                onClick={navigateUp}
                title="Up one level"
                className="p-1.5 text-slate-500 hover:text-brand-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm transition-all"
              >
                <ArrowUp size={15} />
              </button>
            )}
            <button onClick={() => navigateToFolder(null)} className="hover:text-brand-500 font-medium">Root Files</button>
            {breadcrumbs.map((b, idx) => (
              <React.Fragment key={b.id}>
                <ChevronRight size={14} className="text-slate-400" />
                <button 
                  onClick={() => navigateToFolder(b)} 
                  className={`hover:text-brand-500 font-medium ${idx === breadcrumbs.length - 1 ? 'text-slate-700 dark:text-slate-200 font-semibold' : ''}`}
                >
                  {b.name}
                </button>
              </React.Fragment>
            ))}
          </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-2.5">
            <button 
              onClick={() => setIsFolderModalOpen(true)}
              className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <FolderPlus size={16} />
              <span>New Folder</span>
            </button>
            
            <button 
              onClick={() => setIsUploadOpen(true)}
              className="flex items-center gap-1.5 rounded-2xl bg-[linear-gradient(90deg,#456b4d_0%,#648759_55%,#89ad71_100%)] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_18px_40px_rgba(72,113,80,0.24)] transition-all duration-150"
            >
              <Upload size={16} />
              <span>Upload Files</span>
            </button>
          </div>
        </div>
      </section>

      {/* Filter and search bar */}
      <div className="flex flex-col gap-4 rounded-[28px] border border-slate-200/80 bg-white p-4 shadow-[0_14px_40px_rgba(30,41,59,0.06)] dark:border-slate-800 dark:bg-slate-900 md:flex-row md:items-center">
        
        {/* Search */}
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            type="text" 
            placeholder="Search documents..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        {/* File types tabs */}
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 md:pb-0">
          {['All', 'PDF', 'DOCX', 'CSV', 'Images', 'Shared', 'Folders'].map(type => (
            <button
              key={type}
              onClick={() => setFileType(type)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors
                ${fileType === type 
                  ? 'bg-brand-500 text-white' 
                  : 'text-slate-600 bg-slate-50 hover:bg-slate-100 dark:text-slate-400 dark:bg-slate-950 dark:hover:bg-slate-800'}`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Contents Panel */}
      <div className="flex min-h-[calc(100vh-18rem)] flex-1 flex-col overflow-visible rounded-[30px] border border-slate-200/80 bg-white shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400">
            <Loader2 className="animate-spin text-brand-500 mb-2" size={32} />
            <span className="text-sm font-medium">Scanning directory...</span>
          </div>
        ) : (isFoldersTab ? folders.length === 0 : isAllTab ? folders.length === 0 && files.length === 0 : files.length === 0) ? (
          <div className="flex flex-1 flex-col items-center justify-center py-24 text-center">
            <div className="mb-4 rounded-full bg-brand-50 p-4 text-brand-400 dark:bg-brand-950/20 dark:text-brand-300">
              <Folder size={40} />
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-slate-200">
              {isFoldersTab ? 'No folders found' : isAllTab ? 'No files or folders found' : 'This directory is empty'}
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              {isFoldersTab ? 'Create a folder to organize your workspace.' : isAllTab ? 'Upload a new document or create folders to organize your files.' : 'Upload a new document or create folders to organize your files.'}
            </p>
            {!isFoldersTab && (
              <button 
                onClick={() => setIsUploadOpen(true)}
                className="mt-5 rounded-2xl bg-[linear-gradient(90deg,#456b4d_0%,#648759_55%,#89ad71_100%)] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_18px_40px_rgba(72,113,80,0.24)]"
              >
                Upload Document
              </button>
            )}
          </div>
        ) : (
          <div className="max-h-[calc(100vh-18rem)] flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {(isFoldersTab ? folders : isAllTab ? [...folders, ...files] : files).map((item: any) => {
                const isFolderItem = item && item.parent_id !== undefined && item.original_name === undefined && !('extension' in item);

                if (isFolderItem) {
                  const folder = item;
                  return (
                    <div key={folder.id} className="relative overflow-hidden rounded-[26px] border border-slate-200 bg-white p-3 shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
                      <div className="absolute right-3 top-3 z-10">
                        <button
                          data-action-menu-trigger
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleActionMenu(event, folder.id);
                          }}
                          className="rounded-lg border border-slate-200 bg-white/90 p-1.5 text-slate-500 shadow-sm dark:border-slate-700 dark:bg-slate-950/80"
                        >
                          <MoreVertical size={14} />
                        </button>
                        {activeMenuId === folder.id && actionMenuPosition && createPortal(
                          <div ref={actionMenuRef} style={{ top: actionMenuPosition.top, left: actionMenuPosition.left }} className="fixed z-50 w-40 rounded-xl border border-slate-200 bg-white py-1.5 text-left shadow-xl dark:border-slate-800 dark:bg-slate-900">
                            <button onClick={() => { setActiveMenuId(null); setConfirmation({ title: 'Delete folder?', message: 'This will delete the folder and all files inside it.', confirmLabel: 'Delete Folder', onConfirm: () => { setConfirmation(null); api.delete(`/folders/${folder.id}`).then(() => loadDirectory()); } }); }} className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20">
                              <Trash2 size={14} />
                              <span>Delete Folder</span>
                            </button>
                          </div>,
                          document.body
                        )}
                      </div>

                      <div onClick={() => navigateToFolder(folder)} className="cursor-pointer">
                        <div className="flex h-36 items-center justify-center rounded-[22px] border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200 dark:border-slate-800 dark:from-slate-800 dark:to-slate-900">
                          <Folder className="text-brand-400 dark:text-brand-500 fill-brand-400 dark:fill-brand-500" size={42} />
                        </div>
                        <div className="mt-3">
                          <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-200" title={folder.name}>{folder.name}</p>
                          <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-slate-400">Folder</p>
                        </div>
                      </div>
                    </div>
                  );
                }

                const file = item;
                return (
                  <div key={file.id} className="relative overflow-hidden rounded-[26px] border border-slate-200 bg-white p-3 shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
                    <div className="absolute right-3 top-3 z-10">
                      <button
                        data-action-menu-trigger
                        onClick={(event) => { event.stopPropagation(); toggleActionMenu(event, file.id); }}
                        className="rounded-lg border border-slate-200 bg-white/90 p-1.5 text-slate-500 shadow-sm dark:border-slate-700 dark:bg-slate-950/80"
                      >
                        <MoreVertical size={14} />
                      </button>
                      {activeMenuId === file.id && actionMenuPosition && createPortal(
                        <div ref={actionMenuRef} style={{ top: actionMenuPosition.top, left: actionMenuPosition.left }} className="fixed z-50 w-40 rounded-xl border border-slate-200 bg-white py-1.5 text-left shadow-xl dark:border-slate-800 dark:bg-slate-900">
                          <button onClick={(e) => { e.stopPropagation(); setActiveMenuId(null); handleDownload(file); }} className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/50"><Download size={14} /><span>Download</span></button>
                          <button onClick={(e) => { e.stopPropagation(); setActiveMenuId(null); openRenameModal(file); }} className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/50"><Edit3 size={14} /><span>Rename</span></button>
                          <button onClick={(e) => { e.stopPropagation(); setActiveMenuId(null); openMoveModal(file); }} className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/50"><FolderPlus size={14} /><span>Move File</span></button>
                          <button onClick={(e) => { e.stopPropagation(); setActiveMenuId(null); openShareModal(file); }} className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/50"><Share2 size={14} /><span>Share File</span></button>
                          <div className="border-t border-slate-100 dark:border-slate-800 my-1"></div>
                          <button onClick={(e) => { e.stopPropagation(); setActiveMenuId(null); setConfirmation({ title: 'Delete file?', message: `Are you sure you want to delete ${file.original_name}?`, confirmLabel: 'Delete File', onConfirm: () => { setConfirmation(null); handleDeleteFile(file); } }); }} className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20"><Trash2 size={14} /><span>Delete</span></button>
                        </div>,
                        document.body
                      )}
                    </div>

                    <div onClick={() => file.extension === 'csv' && file.processing_status === 'COMPLETED' ? handleCSVPreview(file) : handleFilePreview(file)} className="cursor-pointer">
                      <div className="relative h-36 overflow-hidden rounded-[20px] border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
                        {renderFileThumbnail(file, 'card')}
                        <div className="absolute bottom-2 left-2 rounded-full bg-slate-900/70 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-white">
                          {file.extension?.toUpperCase() || 'FILE'}
                        </div>
                      </div>
                      <div className="mt-3 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-200" title={file.original_name}>{file.original_name}</p>
                          <p className="mt-1 text-[10px] text-slate-400">{formatBytes(file.size)}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${file.processing_status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400' : file.processing_status === 'FAILED' ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400' : 'bg-amber-50 text-amber-600 dark:bg-amber-950/20 dark:text-amber-400'}`}>
                          {file.processing_status}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* --- DRAG & DROP UPLOAD DRAWER MODAL --- */}
      {isUploadOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.18)] dark:border-slate-800 dark:bg-slate-900">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-slate-800 dark:text-slate-200">Upload Documents</h3>
              <button onClick={() => { setIsUploadOpen(false); setUploadQueue([]); }} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500">
                <X size={20} />
              </button>
            </div>

            {/* Drag Area */}
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-brand-500 rounded-2xl py-12 text-center cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-950/10 transition-all flex flex-col items-center justify-center"
            >
              <Upload size={36} className="text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Drag & drop files here</p>
              <p className="text-xs text-slate-400 mt-1">or Click to browse local files</p>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileUpload} 
                multiple 
                className="hidden" 
              />
            </div>

            {/* Upload Queue Progress */}
            {uploadQueue.length > 0 && (
              <div className="flex-1 overflow-y-auto mt-4 space-y-3 pr-1">
                {uploadQueue.map(item => (
                  <div key={item.id} className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-900 rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span className="truncate max-w-[240px]" title={item.name}>{item.name}</span>
                      <span>{item.status}</span>
                    </div>

                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all duration-300 
                          ${item.status === 'Failed' ? 'bg-rose-500' : item.status === 'Duplicate' ? 'bg-amber-500' : 'bg-brand-500'}`}
                        style={{ width: `${item.progress}%` }}
                      ></div>
                    </div>

                    {/* Handle Duplicate resolution UI */}
                    {item.status === 'Duplicate' && (
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-amber-600 font-semibold">Duplicate found. Force upload?</span>
                        <button 
                          onClick={() => handleForceUpload(item)} 
                          className="px-2 py-0.5 bg-amber-500 hover:bg-amber-600 text-white rounded text-[10px] font-bold shadow"
                        >
                          Upload Anyway
                        </button>
                      </div>
                    )}

                    {item.status === 'Failed' && (
                      <p className="text-[10px] text-rose-500 font-medium">{item.error}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* --- CREATE FOLDER MODAL --- */}
      {isFolderModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateFolder} className="w-full max-w-sm rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.18)] dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-bold text-slate-800 dark:text-slate-200 mb-4">New Folder</h3>
            <input 
              type="text" 
              placeholder="Folder Name"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              className="w-full px-4 py-2 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:text-slate-100"
              required
              autoFocus
            />
            <div className="flex items-center justify-end space-x-2 mt-5">
              <button 
                type="button" 
                onClick={() => setIsFolderModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button 
                type="submit"
                className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-lg shadow-md"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- SHARE FILE MODAL --- */}
      {isShareModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="flex max-h-[85vh] w-full max-w-md flex-col rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.18)] dark:border-slate-800 dark:bg-slate-900">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-slate-800 dark:text-slate-200 truncate">Share "{selectedFile?.original_name}"</h3>
              <button onClick={() => setIsShareModalOpen(false)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500">
                <X size={20} />
              </button>
            </div>

            {/* Notification messages */}
            {sharingError && <div className="p-2.5 bg-rose-50 text-rose-600 border border-rose-100 rounded-xl text-xs mb-3">{sharingError}</div>}
            {sharingSuccess && <div className="p-2.5 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-xl text-xs mb-3">{sharingSuccess}</div>}

            <form onSubmit={handleShareSubmit} className="flex gap-2 mb-4">
              <input 
                type="email" 
                placeholder="collaborator@email.com"
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                className="flex-1 px-3 py-1.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 dark:text-slate-100"
                required
              />
              <select 
                value={shareRole}
                onChange={(e) => setShareRole(e.target.value)}
                className="px-2 py-1.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-lg text-xs focus:outline-none dark:text-slate-100"
              >
                <option value="VIEWER">Viewer</option>
                <option value="EDITOR">Editor</option>
              </select>
              <button 
                type="submit"
                className="px-3 py-1.5 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-semibold shadow-md flex items-center gap-1"
              >
                <Plus size={14} /> Share
              </button>
            </form>

            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Shared Access Lists</h4>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs">
              {sharePermissions.length === 0 ? (
                <p className="text-slate-400 italic py-4 text-center">This file is not shared with anyone yet.</p>
              ) : (
                sharePermissions.map(perm => (
                  <div key={perm.id} className="flex items-center justify-between p-2.5 border border-slate-100 dark:border-slate-900 rounded-xl bg-slate-50/50 dark:bg-slate-950/40">
                    <div>
                      <div className="font-semibold text-slate-700 dark:text-slate-300">{perm.email || perm.user_id}</div>
                      <div className="text-[10px] text-slate-400 uppercase font-bold">{perm.permission}</div>
                    </div>
                    <button 
                      onClick={() => handleRevokeShare(perm.user_id)}
                      className="text-rose-500 hover:text-rose-700 font-semibold"
                    >
                      Revoke
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- RENAME MODAL --- */}
      {isRenameModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleRenameSubmit} className="w-full max-w-sm rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.18)] dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-bold text-slate-800 dark:text-slate-200 mb-4">Rename File</h3>
            <input 
              type="text" 
              value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              className="w-full px-4 py-2 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:text-slate-100"
              required
              autoFocus
            />
            <div className="flex items-center justify-end space-x-2 mt-5">
              <button 
                type="button" 
                onClick={() => setIsRenameModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button 
                type="submit"
                className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-lg shadow-md"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- MOVE MODAL --- */}
      {isMoveModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.18)] dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-4 min-w-0 break-words text-base font-bold leading-6 text-slate-800 dark:text-slate-200 [overflow-wrap:anywhere]">
              <span className="block">Move</span>
              <span className="block">&quot;{selectedFile?.original_name}&quot;</span>
            </h3>
            {moveError && <div className="mb-4 rounded-xl border border-rose-100 bg-rose-50 p-3 text-xs font-medium text-rose-600">{moveError}</div>}
            
            <div className="space-y-3">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Target Destination</label>
              <select 
                value={moveTargetFolderId} 
                onChange={(e) => setMoveTargetFolderId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-xl text-sm dark:text-slate-100 focus:outline-none"
              >
                <option value="null">Root Directory</option>
                {/* Normally we can fetch all directories user owns. Let's just list local folders state for MVP */}
                {folders.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end space-x-2 mt-5">
              <button 
                type="button" 
                onClick={() => setIsMoveModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button 
                onClick={handleMoveSubmit}
                className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold rounded-lg shadow-md"
              >
                Move
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- CSV PREVIEW / METADATA DRAWER (SLIDE IN) --- */}
      {selectedFile && (csvPreview || loadingCsv || csvError) && (
        <div className="fixed inset-0 bg-slate-950/20 z-40 flex justify-end">
          {/* Backdrop */}
          <div className="flex-1" onClick={() => setSelectedFile(null)}></div>
          {/* Drawer Body */}
          <div className="flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-slate-200 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.18)] dark:border-slate-800 dark:bg-slate-900">
            
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-150 dark:border-slate-800 mb-4">
              <div>
                <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <FileSpreadsheet className="text-emerald-500" />
                  <span>CSV Dataset Insights</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[400px]">{selectedFile.original_name}</p>
              </div>
              <button onClick={() => { setSelectedFile(null); setCsvPreview(null); }} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500">
                <X size={20} />
              </button>
            </div>

            {loadingCsv ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                <Loader2 className="animate-spin text-brand-500 mb-2" size={28} />
                <span className="text-xs font-semibold">Parsing CSV dataset...</span>
              </div>
            ) : csvError ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-rose-500">
                <X size={36} className="mb-2 p-2 bg-rose-50 rounded-full border border-rose-100" />
                <h4 className="font-bold text-sm">Parsing Failed</h4>
                <p className="text-xs text-slate-400 mt-1">{csvError}</p>
              </div>
            ) : csvPreview && (
              <div className="flex-1 flex flex-col min-h-0 space-y-4">
                
                {/* Meta specifications */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-900 text-center">
                    <div className="text-lg font-bold text-slate-800 dark:text-slate-200">{csvPreview.row_count}</div>
                    <div className="text-[10px] text-slate-400 font-medium">Rows</div>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-900 text-center">
                    <div className="text-lg font-bold text-slate-800 dark:text-slate-200">{csvPreview.column_count}</div>
                    <div className="text-[10px] text-slate-400 font-medium">Columns</div>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-900 text-center">
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">{csvPreview.encoding.toUpperCase()}</div>
                    <div className="text-[10px] text-slate-400 font-medium">Encoding</div>
                  </div>
                </div>

                {/* Table preview */}
                <div className="flex-1 min-h-0 flex flex-col border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-400 uppercase tracking-wider">
                    First 10 Rows Sanitized Preview
                  </div>
                  <div className="flex-1 overflow-auto text-xs">
                    <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-800">
                      <thead className="bg-slate-50/50 dark:bg-slate-950/10 sticky top-0 z-10">
                        <tr>
                          {csvPreview.columns.map((col: string, idx: number) => (
                            <th key={idx} className="px-4 py-2 text-left font-semibold text-slate-500 whitespace-nowrap bg-slate-50 dark:bg-slate-950">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {csvPreview.preview_data.map((row: any, rIdx: number) => (
                          <tr key={rIdx} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/10">
                            {csvPreview.columns.map((col: string, cIdx: number) => (
                              <td key={cIdx} className="px-4 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {String(row[col] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>
      )}

      {selectedFile && (previewUrl || loadingPreview || previewError) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
          <div className="flex h-[min(86vh,780px)] w-full max-w-5xl flex-col overflow-hidden rounded-[30px] border border-slate-200/80 bg-white shadow-[0_28px_80px_rgba(30,41,59,0.24)] dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-black tracking-tight text-slate-800 dark:text-slate-200">{selectedFile.original_name}</h3>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">In-app preview</p>
              </div>
              <button onClick={closePreview} title="Close preview" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 bg-slate-50 p-4 dark:bg-slate-950/50">
              {loadingPreview ? (
                <div className="flex h-full flex-col items-center justify-center text-slate-400">
                  <Loader2 className="mb-2 animate-spin text-brand-500" size={28} />
                  <span className="text-xs font-semibold">Loading file preview...</span>
                </div>
              ) : previewError ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-rose-500">
                  <X size={36} className="mb-2 rounded-full border border-rose-100 bg-rose-50 p-2" />
                  <span className="text-sm font-semibold">Preview unavailable</span>
                  <span className="mt-1 text-xs text-slate-400">{previewError}</span>
                </div>
              ) : previewUrl && ['jpg', 'jpeg', 'png', 'webp'].includes(selectedFile.extension?.toLowerCase()) ? (
                <div className="flex h-full items-center justify-center">
                  <img src={previewUrl} alt={selectedFile.original_name} className="max-h-full max-w-full rounded-2xl object-contain shadow-lg" />
                </div>
              ) : previewUrl && selectedFile.extension?.toLowerCase() === 'pdf' ? (
                <iframe title={`Preview of ${selectedFile.original_name}`} src={previewUrl} className="h-full w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-800" />
              ) : docxHtml ? (
                <article
                  className="h-full overflow-auto rounded-2xl border border-slate-200 bg-white p-8 text-sm leading-7 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  dangerouslySetInnerHTML={{ __html: docxHtml }}
                />
              ) : previewUrl && ['txt', 'csv'].includes(selectedFile.extension?.toLowerCase()) ? (
                <iframe title={`Preview of ${selectedFile.original_name}`} src={previewUrl} className="h-full w-full rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800" />
              ) : (
                <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white text-center dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-950/30 dark:text-brand-300">
                    {getFileIcon(selectedFile.extension)}
                  </div>
                  <h4 className="text-base font-black text-slate-800 dark:text-slate-200">{selectedFile.extension?.toUpperCase()} document</h4>
                  <p className="mt-1 max-w-sm text-xs text-slate-400">This document is open inside Cloud Vault. Use the close button to return to your files.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmation && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_28px_80px_rgba(30,41,59,0.24)] dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-lg font-black tracking-tight text-slate-800 dark:text-slate-200">{confirmation.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{confirmation.message}</p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmation(null)} className="rounded-2xl px-4 py-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
              <button type="button" onClick={confirmation.onConfirm} className="rounded-2xl bg-brand-500 px-4 py-2.5 text-xs font-bold text-white shadow-md transition-colors hover:bg-brand-600">{confirmation.confirmLabel}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
