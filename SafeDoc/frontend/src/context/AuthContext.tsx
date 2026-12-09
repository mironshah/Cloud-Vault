import React, { createContext, useContext, useEffect, useState } from 'react';
import { createClient, Session, User } from '@supabase/supabase-js';
import axios from 'axios';

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL || '';
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY || '';

let supabaseClient: any;
try {
  if (!supabaseUrl || supabaseUrl.includes('placeholder-project')) {
    throw new Error('Supabase configuration is missing or invalid.');
  }
  supabaseClient = createClient(supabaseUrl, supabaseAnonKey);
} catch {
  supabaseClient = {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => {},
      signInWithPassword: async () => ({
        data: { session: null },
        error: { message: `Supabase configuration missing. Add REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY.` },
      }),
      resetPasswordForEmail: async () => ({
        data: null,
        error: { message: `Supabase configuration missing. Add REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY.` },
      }),
      updateUser: async () => ({
        data: { user: null },
        error: { message: `Supabase configuration missing. Add REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY.` },
      }),
    },
  };
}

export const supabase = supabaseClient;

export const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8001/api';

// Export sanitized HTTP Client
export const api = axios.create({
  baseURL: API_URL,
});

interface AuthContextType {
  user: User | null;
  profile: any | null;
  session: Session | null;
  loading: boolean;
  profileError: string | null;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (nextProfile: any) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const fetchProfile = async (token: string, refreshCache = false) => {
    try {
      const res = await api.get('/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(refreshCache ? { 'X-Refresh-Profile': 'true' } : {}),
        }
      });
      setProfileError(null);
      setProfile(res.data);
    } catch (err) {
      console.error("Failed to load user profile from API server:", err);
      setProfile(null);
      if (axios.isAxiosError(err)) {
        setProfileError(err.response?.data?.detail || (err.response ? `Profile request failed (${err.response.status}).` : 'The API server is unreachable.'));
      } else {
        setProfileError('Unable to load your profile.');
      }
    }
  };

  const refreshProfile = async () => {
    if (session?.access_token) {
      await fetchProfile(session.access_token, true);
    }
  };

  const updateProfile = (nextProfile: any) => {
    setProfile(nextProfile);
  };

  useEffect(() => {
    // 1. Check active session
    supabase.auth.getSession().then((res: any) => {
      const session = res?.data?.session;
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.access_token) {
        localStorage.setItem('docman_token', session.access_token);
        fetchProfile(session.access_token).finally(() => setLoading(false));
      } else {
        localStorage.removeItem('docman_token');
        setLoading(false);
      }
    }).catch((err: any) => {
      console.error("Supabase session fetch rejected:", err);
      setLoading(false);
    });

    // 2. Listen for auth changes
    let subscription: any = null;
    try {
      const res = supabase.auth.onAuthStateChange((_event: any, session: any) => {
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.access_token) {
          localStorage.setItem('docman_token', session.access_token);
          fetchProfile(session.access_token).finally(() => setLoading(false));
        } else {
          localStorage.removeItem('docman_token');
          setProfile(null);
          setProfileError(null);
          setProfileError(null);
          setLoading(false);
        }
      });
      subscription = res?.data?.subscription;
    } catch (err) {
      console.error("Failed to register auth state change listener:", err);
    }

    return () => {
      if (subscription) {
        subscription.unsubscribe();
      }
    };
  }, []);

  const logout = async () => {
    setLoading(true);
    await supabase.auth.signOut();
    localStorage.removeItem('docman_token');
    setUser(null);
    setProfile(null);
    setProfileError(null);
    setSession(null);
    setLoading(false);
  };

  return (
    <AuthContext.Provider value={{ user, profile, session, loading, profileError, logout, refreshProfile, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('docman_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('docman_token');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
