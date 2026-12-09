import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { api, supabase } from '../../context/AuthContext';
import { AlertCircle, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { AuthShell } from '../../components/AuthShell';

const registerSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters long'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters long'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

type RegisterSchema = z.infer<typeof registerSchema>;

export const Register: React.FC = () => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<RegisterSchema>({
    resolver: zodResolver(registerSchema)
  });

  const onSubmit = async (formData: RegisterSchema) => {
    setLoading(true);
    setError(null);

    try {
      await api.post('/auth/register', {
        email: formData.email,
        password: formData.password,
        full_name: formData.fullName,
      });

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password,
      });
      if (signInError) {
        if (signInError.message.toLowerCase().includes('email logins are disabled')) {
          setError('Your account was created. Enable the Email provider in Supabase (leave Confirm email off), then sign in with this email and password.');
        } else {
          setError(`Your account was created, but automatic sign-in failed: ${signInError.message}`);
        }
      } else {
        navigate('/');
      }
    } catch (err: unknown) {
      if (axios.isAxiosError<{ detail?: string }>(err)) {
        setError(err.response?.data?.detail || err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to create your account. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Create your account and start storing files in the workspace."
      footer={
        <div className="text-center text-xs text-slate-500 dark:text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-500 hover:text-brand-600">
            Sign in
          </Link>
        </div>
      }
    >
          <div className="mb-6 flex items-center gap-3 rounded-[24px] border border-brand-100 bg-brand-50/80 px-4 py-3 dark:border-brand-900/40 dark:bg-brand-950/20">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-brand-500 shadow-sm dark:bg-slate-900">
              <ShieldCheck size={24} />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Fast account setup</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Start using your account as soon as signup completes</div>
            </div>
          </div>

          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-100 bg-rose-50/90 p-3.5 text-sm text-rose-600 dark:border-rose-950/60 dark:bg-rose-950/20 dark:text-rose-400">
              <AlertCircle size={18} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.24em] text-slate-400">Full name</label>
              <input
                type="text"
                {...register('fullName')}
                placeholder="John Doe"
                className={`w-full rounded-2xl border bg-slate-50 px-4 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:text-slate-100 ${errors.fullName ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 dark:border-slate-800'}`}
              />
              {errors.fullName && <p className="mt-1 text-xs font-medium text-rose-500">{errors.fullName.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.24em] text-slate-400">Email address</label>
              <input
                type="email"
                {...register('email')}
                placeholder="name@company.com"
                className={`w-full rounded-2xl border bg-slate-50 px-4 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:text-slate-100 ${errors.email ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 dark:border-slate-800'}`}
              />
              {errors.email && <p className="mt-1 text-xs font-medium text-rose-500">{errors.email.message}</p>}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.24em] text-slate-400">Password</label>
                <input
                  type="password"
                  {...register('password')}
                  placeholder="Create a password"
                  className={`w-full rounded-2xl border bg-slate-50 px-4 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:text-slate-100 ${errors.password ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 dark:border-slate-800'}`}
                />
                {errors.password && <p className="mt-1 text-xs font-medium text-rose-500">{errors.password.message}</p>}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.24em] text-slate-400">Confirm password</label>
                <input
                  type="password"
                  {...register('confirmPassword')}
                  placeholder="Repeat password"
                  className={`w-full rounded-2xl border bg-slate-50 px-4 py-3 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:text-slate-100 ${errors.confirmPassword ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 dark:border-slate-800'}`}
                />
                {errors.confirmPassword && <p className="mt-1 text-xs font-medium text-rose-500">{errors.confirmPassword.message}</p>}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(90deg,#456b4d_0%,#648759_55%,#89ad71_100%)] px-4 py-3.5 text-sm font-semibold text-white shadow-[0_18px_40px_rgba(72,113,80,0.24)] transition-transform hover:-translate-y-0.5 disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Creating account...</span>
                </>
              ) : (
                <>
                  <span>Create account</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>
    </AuthShell>
  );
};
