import { createContext, useContext, ReactNode, useEffect } from 'react';
import { useAuth, Unite } from '@/contexts/AuthContext';

interface UniteContextType {
  unite: Unite;
  isDetergents: boolean;
  isSoufflage: boolean;
  labelLigne: string;
  labelLignes: string;
  labelLigneDeProduction: string;
}

const UniteContext = createContext<UniteContextType | undefined>(undefined);

export function UniteProvider({ unite, children }: { unite: Unite; children: ReactNode }) {
  const isDetergents = unite === 'detergents';
  const isSoufflage = unite === 'soufflage';

  useEffect(() => {
    if (isSoufflage) {
      document.body.classList.add('theme-soufflage');
    } else {
      document.body.classList.remove('theme-soufflage');
    }
    return () => document.body.classList.remove('theme-soufflage');
  }, [isSoufflage]);

  const value: UniteContextType = {
    unite,
    isDetergents,
    isSoufflage,
    labelLigne: isSoufflage ? 'Machine' : 'Ligne',
    labelLignes: isSoufflage ? 'Machines' : 'Lignes',
    labelLigneDeProduction: isSoufflage ? 'Machine' : 'Ligne de production',
  };

  return (
    <UniteContext.Provider value={value}>
      {children}
    </UniteContext.Provider>
  );
}

export function useUnite() {
  const ctx = useContext(UniteContext);
  if (!ctx) throw new Error('useUnite must be used within UniteProvider');
  return ctx;
}
