import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User, Session } from '@supabase/supabase-js';

export type Unite = 'detergents' | 'soufflage';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  unite: Unite | null;
  loading: boolean;
  signIn: (email: string, password: string, expectedUnite: Unite) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, unite: Unite, displayName?: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const getMetadataUnite = (user: User | null): Unite | null => {
  const value = user?.user_metadata?.unite;
  return value === 'soufflage' || value === 'detergents' ? value : null;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [unite, setUnite] = useState<Unite | null>(null);
  const [loading, setLoading] = useState(true);

  const ensureProfile = async (authUser: User, fallbackUnite: Unite | null) => {
    if (!fallbackUnite) return;

    const { data: existing } = await supabase
      .from('profiles')
      .select('id')
      .eq('user_id', authUser.id)
      .maybeSingle();

    if (existing) return;

    await supabase.from('profiles').insert({
      user_id: authUser.id,
      unite: fallbackUnite,
      display_name: authUser.user_metadata?.display_name || authUser.email || null,
    });
  };

  const fetchUnite = async (authUser: User): Promise<Unite | null> => {
    const fallbackUnite = getMetadataUnite(authUser);

    const { data } = await supabase
      .from('profiles')
      .select('unite')
      .eq('user_id', authUser.id)
      .maybeSingle();

    const profileUnite = data?.unite as Unite | undefined;
    if (profileUnite === 'detergents' || profileUnite === 'soufflage') return profileUnite;

    if (fallbackUnite) {
      void ensureProfile(authUser, fallbackUnite);
      return fallbackUnite;
    }

    return null;
  };

  const syncSession = async (nextSession: Session | null) => {
    setSession(nextSession);
    setUser(nextSession?.user ?? null);

    if (!nextSession?.user) {
      setUnite(null);
      setLoading(false);
      return;
    }

    const resolvedUnite = await fetchUnite(nextSession.user);
    setUnite(resolvedUnite);
    setLoading(false);
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void syncSession(nextSession);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      void syncSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string, expectedUnite: Unite) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };

    const userUnite = data.user ? await fetchUnite(data.user) : null;
    if (userUnite !== expectedUnite) {
      await supabase.auth.signOut();
      return { error: 'Accès non autorisé à cette unité.' };
    }

    setUnite(userUnite);
    return { error: null };
  };

  const signUp = async (email: string, password: string, unite: Unite, displayName?: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { unite, display_name: displayName || email },
      },
    });

    if (error) return { error: error.message };
    if (data.user) void ensureProfile(data.user, unite);

    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setUnite(null);
    setLoading(false);
  };

  return (
    <AuthContext.Provider value={{ user, session, unite, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
