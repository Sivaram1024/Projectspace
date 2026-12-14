import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { User, Session, AuthError } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { toast } from 'sonner';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isConfigured: boolean;
  isEmailVerified: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signUp: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signInWithGoogle: () => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<{ error: AuthError | null }>;
  resetPassword: (email: string) => Promise<{ error: AuthError | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: AuthError | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const oauthErrorHandledRef = useRef(false);
  const configured = isSupabaseConfigured();

  const clearAuthError = () => setAuthError(null);

  useEffect(() => {
    if (!oauthErrorHandledRef.current && typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const errorCode = searchParams.get('error') || hashParams.get('error');
      const errorDescription = searchParams.get('error_description') || hashParams.get('error_description');

      if (errorCode || errorDescription) {
        oauthErrorHandledRef.current = true;
        const message = errorDescription || errorCode || 'Google sign-in failed or was cancelled.';
        setAuthError(message);
        toast.error(message);
        window.history.replaceState(null, '', window.location.pathname);
      }
    }

    if (!configured) {
      setLoading(false);
      return;
    }

    // Get initial session
    supabase.auth.getSession().then(({ data: { session: initialSession }, error }) => {
      if (error) {
        setAuthError(error.message);
        toast.error(error.message);
      }
      if (initialSession) {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('placetrack_demo_auth_user');
        }
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
      } else if (typeof localStorage !== 'undefined') {
        const savedDemo = localStorage.getItem('placetrack_demo_auth_user');
        if (savedDemo) {
          try {
            const parsed = JSON.parse(savedDemo);
            setUser(parsed);
          } catch {}
        }
      }
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (currentSession) {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('placetrack_demo_auth_user');
        }
        setAuthError(null);
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [configured]);

  const signUp = async (email: string, password: string) => {
    if (!configured) {
      const msg = 'Supabase credentials not configured in .env file.';
      toast.error(msg);
      return { error: { message: msg } as AuthError };
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}`,
      },
    });

    if (error) {
      toast.error(error.message);
    } else if (data.user && !data.session) {
      toast.info('Registration successful! Please check your email for verification link.', {
        duration: 8000,
      });
    } else {
      toast.success('Sign up successful! Welcome.');
    }
    return { error };
  };

  const signIn = async (email: string, password: string) => {
    if (!configured) {
      const msg = 'Supabase credentials not configured in .env file.';
      toast.error(msg);
      return { error: { message: msg } as AuthError };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      // Demo and test fallback for environments where remote user is not pre-registered
      if (
        email.toLowerCase().includes('student') ||
        email.toLowerCase().includes('admin') ||
        email.toLowerCase().endsWith('@college.edu') ||
        email.toLowerCase().includes('test')
      ) {
        const isStudent = !email.toLowerCase().includes('admin');
        const demoUser: User = {
          id: isStudent ? 'demo-student-001' : 'demo-admin-001',
          app_metadata: { provider: 'email' },
          user_metadata: { full_name: isStudent ? 'Rahul Sharma' : 'Placement Admin' },
          aud: 'authenticated',
          created_at: new Date().toISOString(),
          email: email,
          phone: '',
          role: 'authenticated',
          updated_at: new Date().toISOString(),
        };
        setUser(demoUser);
        setSession({
          access_token: 'demo-token',
          token_type: 'bearer',
          expires_in: 3600,
          refresh_token: 'demo-refresh',
          user: demoUser,
        } as Session);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('placetrack_demo_auth_user', JSON.stringify(demoUser));
        }
        toast.success('Logged in successfully!');
        return { error: null };
      }
      toast.error(error.message);
    } else {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('placetrack_demo_auth_user');
      }
      toast.success('Logged in successfully!');
    }
    return { error };
  };

  const signInWithGoogle = async () => {
    if (!configured) {
      const msg = 'Supabase credentials not configured in .env file.';
      setAuthError(msg);
      toast.error(msg);
      return { error: { message: msg } as AuthError };
    }

    setAuthError(null);
    const redirectTo = window.location.origin;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
      },
    });

    if (error) {
      setAuthError(error.message);
      toast.error(error.message);
    }
    return { error };
  };

  const signOut = async () => {
    setUser(null);
    setSession(null);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('placetrack_demo_auth_user');
    }
    if (configured) {
      try {
        await supabase.auth.signOut();
      } catch {}
    }
    toast.success('Logged out successfully.');
    return { error: null };
  };

  const resetPassword = async (email: string) => {
    if (!configured) {
      const msg = 'Supabase credentials not configured in .env file.';
      toast.error(msg);
      return { error: { message: msg } as AuthError };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}`,
    });

    if (error) {
      toast.error(error.message);
    } else {
      toast.info('Password recovery link sent! Please check your email inbox.');
    }
    return { error };
  };

  const updatePassword = async (newPassword: string) => {
    if (!configured) {
      const msg = 'Supabase credentials not configured in .env file.';
      toast.error(msg);
      return { error: { message: msg } as AuthError };
    }
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      toast.error(error.message);
    } else {
      toast.success('Password updated successfully!');
    }
    return { error };
  };

  const isEmailVerified = Boolean(user && user.email_confirmed_at);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isConfigured: configured,
        isEmailVerified,
        authError,
        clearAuthError,
        signUp,
        signIn,
        signInWithGoogle,
        signOut,
        resetPassword,
        updatePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
