import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface Poste {
  id: string;
  nom: string;
  ligne_id: string;
  unite: string;
  nb_operateurs_requis?: number;
}

export function usePostes(unite: string = 'detergents') {
  const [postes, setPostes] = useState<Poste[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('postes' as any)
      .select('*')
      .eq('unite', unite)
      .order('nom');
    setPostes((data || []) as unknown as Poste[]);
    setLoading(false);
  }, [unite]);

  useEffect(() => { fetch(); }, [fetch]);

  const create = async (nom: string, ligne_id: string, nb_operateurs_requis: number = 1) => {
    const { data, error } = await supabase
      .from('postes' as any)
      .insert({ nom, ligne_id, unite, nb_operateurs_requis } as any)
      .select()
      .single();
    if (!error && data) await fetch();
    return { data, error };
  };

  const update = async (id: string, patch: Partial<Poste>) => {
    const { error } = await supabase.from('postes' as any).update(patch as any).eq('id', id);
    if (!error) await fetch();
    return { error };
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from('postes' as any).delete().eq('id', id);
    if (!error) await fetch();
    return { error };
  };

  return { postes, loading, refetch: fetch, create, update, remove };
}
