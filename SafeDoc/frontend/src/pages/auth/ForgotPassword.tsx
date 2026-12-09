import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { supabase } from '../../context/AuthContext';
import { AlertCircle, ArrowLeft, Loader2, MailQuestion, ShieldCheck } from 'lucide-react';
import { AuthShell } from '../../components/AuthShell';

const forgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

type ForgotPasswordSchema = z.infer<typeof forgotPasswordSchema>;

export const ForgotPassword: React.FC = () => {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<ForgotPasswordSchema>({
    resolver: zodResolver(forgotPasswordSchema)
  });

  const onSubmit = async (data: ForgotPasswordSchema) => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(data.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        setError(error.message);
      } else {
        setSuccess('Password reset link sent. Please check your inbox.');
      }
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We will send a secure reset link to your email address."
      footer={
        <div className="text-center text-xs text-slate-500 dark:text-slate-400">
          <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-brand-500 hover:text-brand-600">
            <ArrowLeft size={14} />
            Back to sign in
          </Link>
        </div>
      }
    >
      <div className="mb-6 flex items-center gap-3 rounded-[24px] border border-brand-100 bg-brand-50/80 px-4 py-3 dark:border-brand-900/40 dark:bg-brand-950/20">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-brand-500 shadow-sm dark:bg-slate-900">
          <MailQuestion size={24} />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Need a new link?</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">We will send instructions to your inbox</div>
        </div>
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-100 bg-rose-50/90 p-3.5 text-sm text-rose-600 dark:border-rose-950/60 dark:bg-rose-950/20 dark:text-rose-400">
          <AlertCircle size={18} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-emerald-100 bg-emerald-50/90 p-3.5 text-sm text-emerald-600 dark:border-emerald-950/60 dark:bg-emerald-950/20 dark:text-emerald-400">
          <ShieldCheck size={18} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.24em] text-slate-400">
            Email address
          </label>
          <input
            type="email"
            {...register('email')}
            placeholder="name@company.com"
            className={`w-full rounded-2xl border bg-slate-50 px-4 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:text-slate-100
              ${errors.email ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 dark:border-slate-800'}`}
          />
          {errors.email && <p className="mt-1 text-xs font-medium text-rose-500">{errors.email.message}</p>}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(90deg,#456b4d_0%,#648759_55%,#89ad71_100%)] px-4 py-3.5 text-sm font-semibold text-white shadow-[0_18px_40px_rgba(72,113,80,0.24)] transition-transform hover:-translate-y-0.5 disabled:opacity-70"
        >
          {loading ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              <span>Sending link...</span>
            </>
          ) : (
            <span>Send reset link</span>
          )}
        </button>
      </form>
    </AuthShell>
  );
};
