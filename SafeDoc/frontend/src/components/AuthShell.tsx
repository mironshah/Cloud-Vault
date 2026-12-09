import React from 'react';
import { ArrowUpRight, Cloud, FileText, FolderOpen, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const AuthShell: React.FC<AuthShellProps> = ({ title, subtitle, children, footer }) => {
  return (
    <main className="auth-page">
      <section className="auth-showcase" aria-label="Cloud Vault">
        <div className="auth-orbit auth-orbit-one" />
        <div className="auth-orbit auth-orbit-two" />

        <Link to="/login" className="auth-brand" aria-label="Cloud Vault home">
          <span className="auth-brand-mark"><Cloud size={23} strokeWidth={2.2} /></span>
          <span className="auth-brand-name">cloud<span>vault</span></span>
          <span className="auth-brand-dot" />
        </Link>

        <div className="auth-showcase-copy">
          <div className="auth-eyebrow"><Sparkles size={14} /> YOUR SPACE, REIMAGINED</div>
          <h1>Everything you love.<br /><span>Right where it belongs.</span></h1>
          <p>A little more room to think. A beautiful, private home for all your important things.</p>
        </div>

        <div className="vault-art" aria-hidden="true">
          <div className="vault-glow" />
          <div className="vault-ring vault-ring-back" />
          <div className="vault-ring vault-ring-front" />
          <div className="vault-core"><Cloud size={52} strokeWidth={1.4} /></div>
          <div className="vault-file vault-file-one">
            <span className="vault-file-icon vault-file-pdf"><FileText size={17} /></span>
            <span><b>Brand book.pdf</b><small>PDF · 2.4 MB</small></span>
            <span className="vault-file-check"><ShieldCheck size={15} /></span>
          </div>
          <div className="vault-file vault-file-two">
            <span className="vault-file-icon vault-file-folder"><FolderOpen size={17} /></span>
            <span><b>Summer collection</b><small>12 items · Private</small></span>
          </div>
          <div className="vault-sync"><span /> ALL FILES IN SYNC</div>
          <div className="vault-sparkle vault-sparkle-one">✳</div>
          <div className="vault-sparkle vault-sparkle-two">✦</div>
        </div>

        <div className="auth-showcase-bottom">
          <div className="auth-trust"><LockKeyhole size={15} /> YOUR FILES STAY YOURS</div>
          <div className="auth-slide">01 <span /> 03 <ArrowUpRight size={15} /></div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-mobile-brand">
          <span className="auth-brand-mark"><Cloud size={21} strokeWidth={2.2} /></span>
          <span className="auth-brand-name">cloud<span>vault</span></span>
          <span className="auth-brand-dot" />
        </div>

        <div className="auth-panel-inner">
          <div className="auth-panel-topline">
            <span>PRIVATE CLOUD STORAGE</span>
            <span className="auth-secure"><ShieldCheck size={14} /> ENCRYPTED</span>
          </div>
          <header className="auth-heading">
            <div className="auth-heading-mark"><LockKeyhole size={18} /></div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </header>

          <div className="auth-form-card">{children}</div>
          {footer && <div className="auth-footer">{footer}</div>}
          <div className="auth-legal">
            <span>Your files are yours. Always.</span>
            <span className="auth-copyright">© 2026 Cloud Vault</span>
          </div>
        </div>
      </section>
    </main>
  );
};
