import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  LayoutDashboard, 
  FolderClosed, 
  Share2, 
  History, 
  ShieldAlert, 
  LogOut, 
  Menu,
  X,
  HardDrive,
  User
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { profile, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);

  const formatBytes = (bytes: number, decimals = 2) => {
    if (!bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const usagePercent = profile 
    ? Math.min(Math.round((profile.storage_used / profile.storage_quota) * 100), 100)
    : 0;

  const links = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/files', label: 'My Files', icon: FolderClosed },
    { to: '/shared', label: 'Shared', icon: Share2 },
    { to: '/activity', label: 'Activity Logs', icon: History },
    { to: '/profile', label: 'Profile', icon: User },
  ];

  if (profile?.role === 'ADMIN') {
    links.push({ to: '/admin', label: 'Admin Panel', icon: ShieldAlert });
  }

  const toggleSidebar = () => setIsOpen(!isOpen);

  const navLinkClass = ({ isActive }: { isActive: boolean }) => `
    flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-all duration-150
    ${isActive
      ? 'bg-white/10 text-white shadow-[0_12px_30px_rgba(76,90,160,0.28)]'
      : 'text-slate-300/90 hover:bg-white/5 hover:text-white'}
  `;

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[linear-gradient(180deg,#17251f_0%,#20352a_100%)] p-4 md:p-5">
      <div className="flex items-center gap-3 rounded-3xl px-3 py-4">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-white shadow-inner">
          <HardDrive className="h-6 w-6" />
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.28em] text-white/45">Cloud workspace</div>
          <span className="text-lg font-bold tracking-tight text-white">Cloud Vault</span>
        </div>
      </div>

      <nav className="mt-8 flex-1 space-y-2 overflow-y-auto pr-1">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <NavLink 
              key={link.to} 
              to={link.to} 
              className={navLinkClass}
              onClick={() => setIsOpen(false)}
            >
              <Icon className="h-5 w-5" />
              <span>{link.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-auto space-y-4 pt-4">
        {profile && (
          <div className="rounded-[28px] border border-white/10 bg-white/5 p-4 text-white shadow-[0_24px_50px_rgba(0,0,0,0.24)]">
            <div className="mb-3 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45">
              <span className="flex items-center gap-1.5"><HardDrive size={12} /> Storage</span>
              <span>{usagePercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div 
                className="h-full rounded-full bg-[linear-gradient(90deg,#d3f26a_0%,#89cdb4_100%)] transition-all duration-300"
                style={{ width: `${usagePercent}%` }}
              ></div>
            </div>
            <div className="mt-2 text-[11px] text-white/60">
              {formatBytes(profile.storage_used)} of {formatBytes(profile.storage_quota)} used
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button 
            onClick={logout}
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white/85 transition-colors hover:bg-white/10"
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header Bar */}
      <div className="sticky top-0 z-50 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center space-x-2">
          <div className="bg-brand-500 text-white p-1.5 rounded-xl">
            <HardDrive className="h-5 w-5" />
          </div>
          <span className="font-bold text-md text-slate-800">Cloud Vault</span>
        </div>
        <button 
          onClick={toggleSidebar}
          className="rounded-xl p-2 text-slate-700 hover:bg-slate-100"
        >
          {isOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Desktop Sidebar (Permanent) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[300px] flex-shrink-0 overflow-hidden border-r border-white/10 md:block">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer (Overlay) */}
      {isOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={toggleSidebar}></div>
          <div className="relative z-50 flex h-full w-[300px] flex-col overflow-hidden shadow-2xl animate-slide-in">
            <SidebarContent />
          </div>
        </div>
      )}
    </>
  );
};
