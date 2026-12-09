import React, { useEffect, useState } from 'react';
import { useAuth, api } from '../context/AuthContext';
import { User, Mail, Shield, HardDrive, Calendar, Edit2, CheckCircle2, AlertTriangle, Loader2, Upload, ImagePlus } from 'lucide-react';

export const Profile: React.FC = () => {
  const { profile, profileError, refreshProfile, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(profile?.avatar_url || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!avatarFile) return;
    const previewUrl = URL.createObjectURL(avatarFile);
    setAvatarPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [avatarFile]);

  if (!profile) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center text-slate-400">
        {profileError ? <AlertTriangle className="text-rose-500" size={28} /> : <Loader2 className="animate-spin text-brand-500" size={24} />}
        <span>{profileError || 'Loading profile data...'}</span>
        {profileError && <button type="button" onClick={() => refreshProfile()} className="rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600">Retry</button>}
      </div>
    );
  }

  const formatBytes = (bytes: number, decimals = 2) => {
    if (!bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const usagePercent = Math.min(Math.round((profile.storage_used / profile.storage_quota) * 100), 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      let latestProfile = profile;
      if (avatarFile) {
        const formData = new FormData();
        formData.append('avatar', avatarFile);
        const avatarResponse = await api.post('/auth/me/avatar', formData, {
        });
        latestProfile = avatarResponse.data;
      }

      const profileResponse = await api.patch('/auth/me', { full_name: fullName.trim() });
      updateProfile({
        ...latestProfile,
        ...profileResponse.data,
      });
      setAvatarFile(null);
      setSuccess('Profile details updated successfully!');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to update profile information.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-5 md:p-8">
      <section className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.24em] text-brand-600 dark:bg-brand-950/30 dark:text-brand-300">
          <User size={12} />
          Workspace
        </div>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">Account Profile</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Manage your account information and default system preferences.</p>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Profile Card Summary */}
        <div className="flex flex-col items-center space-y-5 rounded-[30px] border border-slate-200/80 bg-white p-5 text-center shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
          <div className="relative">
            {avatarPreview ? (
              <img 
                src={avatarPreview} 
                alt={profile.full_name || 'User Avatar'} 
                className="h-24 w-24 rounded-full border-2 border-brand-500 object-cover shadow-md"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-full border border-brand-100 bg-brand-50 text-brand-500 shadow-inner dark:border-slate-700 dark:bg-slate-800 dark:text-brand-400">
                <User size={40} />
              </div>
            )}
            <span className={`absolute bottom-0 right-2 px-2 py-0.5 text-[9px] uppercase font-extrabold rounded-full border shadow-sm
              ${profile.role === 'ADMIN' 
                ? 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-900' 
                : 'bg-brand-50 text-brand-600 border-brand-200 dark:bg-brand-950/20 dark:text-brand-400 dark:border-brand-900'}`}
            >
              {profile.role}
            </span>
          </div>

          <div>
            <h3 className="text-lg font-black tracking-tight text-slate-800 dark:text-slate-200">{profile.full_name || 'Anonymous User'}</h3>
            <p className="text-xs text-slate-400">{profile.email}</p>
          </div>

          {/* Details list */}
          <div className="w-full space-y-3.5 border-t border-slate-100 pt-5 text-left text-xs dark:border-slate-800">
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
              <Mail className="h-4 w-4 shrink-0 text-brand-400" />
              <span className="truncate">{profile.email}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
              <Shield className="h-4 w-4 shrink-0 text-brand-400" />
              <span>Role Privilege: <strong className="font-semibold text-slate-600 dark:text-slate-300">{profile.role}</strong></span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
              <Calendar className="h-4 w-4 shrink-0 text-brand-400" />
              <span>Registered: <strong className="font-semibold text-slate-600 dark:text-slate-300">{new Date(profile.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</strong></span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              <span>Status: <span className="px-1.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 font-bold rounded text-[10px]">ACTIVE</span></span>
            </div>
          </div>
        </div>

        {/* Edit and Storage details */}
        <div className="space-y-6">
          {/* Storage Quota Panel */}
          <div className="space-y-5 rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
            <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
              <HardDrive className="h-5 w-5 text-brand-500" />
              <h2 className="text-xl font-black tracking-tight">Storage Usage Details</h2>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Used Quota space ({usagePercent}%)</span>
                <span>{formatBytes(profile.storage_used)} / {formatBytes(profile.storage_quota)}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div 
                  className={`h-full rounded-full transition-all duration-300 ${usagePercent > 90 ? 'bg-rose-500' : 'bg-[linear-gradient(90deg,#456b4d_0%,#89ad71_100%)]'}`}
                  style={{ width: `${usagePercent}%` }}
                ></div>
              </div>
              <p className="text-[11px] text-slate-400">Your total storage quota is set to 3 GB. To request more storage space, contact the administrator.</p>
            </div>
          </div>

          {/* Edit Form */}
          <div className="rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_60px_rgba(30,41,59,0.08)] dark:border-slate-800 dark:bg-slate-900 md:p-6">
            <div className="mb-6 flex items-center gap-2 text-slate-800 dark:text-slate-200">
              <Edit2 className="h-5 w-5 text-brand-500" />
              <h2 className="text-xl font-black tracking-tight">Modify Profile Details</h2>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 rounded-2xl border border-rose-100 bg-rose-50 p-3.5 text-xs font-medium text-rose-600 dark:border-rose-900 dark:bg-rose-950/20 dark:text-rose-400">
                  <AlertTriangle size={16} />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-100 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-600 animate-fade-in dark:border-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-400">
                  <CheckCircle2 size={16} />
                  <span>{success}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Full Name</label>
                <input 
                  type="text" 
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  required
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Avatar Image</label>
                <label
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const file = event.dataTransfer.files[0];
                    if (file) setAvatarFile(file);
                  }}
                  className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-4 transition-colors hover:border-brand-400 hover:bg-brand-50/40 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-brand-500"
                >
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-950/30 dark:text-brand-300">
                    {avatarFile ? <ImagePlus size={20} /> : <Upload size={20} />}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{avatarFile?.name || 'Choose an image or drag it here'}</div>
                    <div className="text-[10px] text-slate-400">JPG, PNG, or WEBP up to 5 MB</div>
                  </div>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => setAvatarFile(event.target.files?.[0] || null)} />
                </label>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(90deg,#456b4d_0%,#648759_55%,#89ad71_100%)] px-6 py-3 text-xs font-bold text-white shadow-[0_18px_40px_rgba(72,113,80,0.24)] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60 md:w-auto"
              >
                {saving && <Loader2 className="animate-spin" size={14} />}
                <span>{saving ? 'Saving...' : 'Save Profile Changes'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
