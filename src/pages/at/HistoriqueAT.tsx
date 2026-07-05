import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AppSidebar } from '@/components/AppSidebar';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Eye, Pencil, FileText, Trash2, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { exportDeclarationATPDF } from '@/utils/pdfAccidentISO';
import type { Post, Employee } from '@/types/hr';

const GRAVITES = [
  { value: 'sans_arret', label: 'Sans arrêt', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { value: 'avec_arret_court', label: 'Arrêt court', color: 'bg-orange-100 text-orange-800 border-orange-300' },
  { value: 'avec_arret_long', label: 'Arrêt long', color: 'bg-red-100 text-red-800 border-red-300' },
  { value: 'grave_mortel', label: 'Grave / Mortel', color: 'bg-red-200 text-red-900 border-red-500' },
];

const getGraviteColor = (g: string) => GRAVITES.find(x => x.value === g)?.color || 'bg-muted text-muted-foreground';
const getGraviteLabel = (g: string) => GRAVITES.find(x => x.value === g)?.label || g;

const getStatutLabel = (s: string) => {
  switch (s) {
    case 'a_faire': return 'À faire';
    case 'en_cours': return 'En cours';
    case 'cloturee': case 'termine': return 'Clôturée';
    default: return s;
  }
};
const getStatutBadge = (s: string) => {
  switch (s) {
    case 'a_faire': return 'bg-gray-100 text-gray-700';
    case 'en_cours': return 'bg-orange-100 text-orange-800';
    case 'cloturee': case 'termine': return 'bg-emerald-100 text-emerald-800';
    default: return 'bg-muted text-muted-foreground';
  }
};

export default function HistoriqueAT() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { employees, posts, processes } = useHRStore();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const isSoufflage = u === 'soufflage';
  const prefix = isSoufflage ? '/soufflage' : '';

  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterLigneMachine, setFilterLigneMachine] = useState('all');
  const [filterGravite, setFilterGravite] = useState('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [detailAccident, setDetailAccident] = useState<any>(null);

  const { data: accidents = [], isLoading } = useQuery({
    queryKey: ['accidents', u],
    queryFn: async () => {
      const { data, error } = await supabase.from('accidents').select('*').eq('unite', u).order('date_accident', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: lignes = [] } = useQuery({
    queryKey: ['lignes-at', u],
    queryFn: async () => { const { data } = await supabase.from('lignes').select('id, nom').eq('unite', u); return data || []; },
    enabled: !isSoufflage,
  });

  const { data: machines = [] } = useQuery({
    queryKey: ['machines-at', u],
    queryFn: async () => { const { data } = await supabase.from('machines').select('id, nom').eq('unite', u); return data || []; },
    enabled: isSoufflage,
  });

  const postMap = useMemo(() => {
    const m: Record<string, Post> = {};
    posts.forEach(p => { m[p.id] = p; });
    return m;
  }, [posts]);

  const empMap = useMemo(() => {
    const m: Record<string, Employee> = {};
    employees.forEach(e => { m[e.id] = e; });
    return m;
  }, [employees]);

  const filteredAccidents = useMemo(() => {
    return accidents.filter(a => {
      if (filterDateFrom && a.date_accident < filterDateFrom) return false;
      if (filterDateTo && a.date_accident > filterDateTo) return false;
      if (filterGravite !== 'all' && a.gravite !== filterGravite) return false;
      if (filterLigneMachine !== 'all') {
        if (isSoufflage) { if (a.equipement_id !== filterLigneMachine) return false; }
        else { if (a.ligne_id !== filterLigneMachine) return false; }
      }
      return true;
    });
  }, [accidents, filterDateFrom, filterDateTo, filterGravite, filterLigneMachine, isSoufflage]);

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('accidents').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accidents', u] });
      toast({ title: 'Accident supprimé' });
      setDeleteId(null);
    },
  });

  const resetFilters = () => { setFilterDateFrom(''); setFilterDateTo(''); setFilterLigneMachine('all'); setFilterGravite('all'); };

  const getEmpName = (id: string) => { const e = empMap[id]; return e ? `${e.firstName} ${e.lastName}` : '—'; };
  const getEmpPost = (id: string) => { const e = empMap[id]; return e ? postMap[e.postId]?.name || '—' : '—'; };
  const getLocName = (a: any) => {
    if (isSoufflage) return machines.find(m => m.id === a.equipement_id)?.nom || '—';
    return lignes.find(l => l.id === a.ligne_id)?.nom || '—';
  };

  // KPIs
  const totalAT = filteredAccidents.length;
  const avecArret = filteredAccidents.filter(a => a.gravite !== 'sans_arret').length;
  const totalJoursArret = filteredAccidents.reduce((s, a) => s + (a.jours_arret_previsionnels || a.jours_arret || 0) + (a.jours_arret_reels || 0), 0);
  const clotures = filteredAccidents.filter(a => a.statut_enquete === 'cloturee' || a.statut_enquete === 'termine').length;

  // Detail modal
  const detailView = detailAccident && (
    <Dialog open={!!detailAccident} onOpenChange={() => setDetailAccident(null)}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" style={{ padding: 32, borderRadius: 12 }}>
        <DialogHeader>
          <DialogTitle style={{ color: '#1B2B4B', fontSize: 18, fontWeight: 700 }}>{detailAccident.numero_accident}</DialogTitle>
          <p style={{ color: '#6B7280', fontSize: 14 }}>{detailAccident.date_accident ? format(new Date(detailAccident.date_accident + 'T00:00:00'), 'dd MMMM yyyy', { locale: fr }) : '—'}</p>
        </DialogHeader>
        <div className="space-y-4 mt-4">
          <Badge className={getGraviteColor(detailAccident.gravite)}>{getGraviteLabel(detailAccident.gravite)}</Badge>
          
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div><span style={{ color: '#6B7280' }}>Victime :</span> <strong>{getEmpName(detailAccident.employe_id)}</strong></div>
            <div><span style={{ color: '#6B7280' }}>Poste :</span> {getEmpPost(detailAccident.employe_id)}</div>
            <div><span style={{ color: '#6B7280' }}>Lieu / Zone :</span> {detailAccident.zone_lieu || '—'}</div>
            <div><span style={{ color: '#6B7280' }}>{isSoufflage ? 'Machine' : 'Ligne'} :</span> {getLocName(detailAccident)}</div>
            <div className="col-span-2"><span style={{ color: '#6B7280' }}>Activité :</span> {detailAccident.activite_moment || '—'}</div>
          </div>

          <div className="p-3 rounded-lg bg-muted text-sm">
            <p style={{ color: '#6B7280', fontSize: 12 }}>Description</p>
            <p className="whitespace-pre-wrap mt-1">{detailAccident.description || '—'}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><span style={{ color: '#6B7280' }}>Nature blessure :</span> {detailAccident.nature_blessure || '—'}</div>
            <div><span style={{ color: '#6B7280' }}>Partie corps :</span> {detailAccident.partie_corps || '—'}</div>
            <div><span style={{ color: '#6B7280' }}>Jours arrêt prév. :</span> {detailAccident.jours_arret_previsionnels || 0}</div>
            <div><span style={{ color: '#6B7280' }}>Jours arrêt réels :</span> {detailAccident.jours_arret_reels || 0}</div>
            <div><span style={{ color: '#6B7280' }}>Hospitalisation :</span> {detailAccident.hospitalisation || '—'}</div>
            <div><span style={{ color: '#6B7280' }}>EPI portés :</span> {detailAccident.epi_portes || '—'}</div>
            <div><span style={{ color: '#6B7280' }}>Soins :</span> {detailAccident.soins || '—'}</div>
            <div><span style={{ color: '#6B7280' }}>Témoins :</span> {detailAccident.temoins || '—'}</div>
          </div>
        </div>

        <div className="flex justify-between mt-6">
          <Button variant="outline" onClick={() => exportDeclarationATPDF(detailAccident, employees, lignes as any, posts)}>
            <FileText className="h-4 w-4 mr-2" /> Exporter PDF
          </Button>
          <Button style={{ backgroundColor: '#1B2B4B' }} className="text-white" onClick={() => { setDetailAccident(null); navigate(`${prefix}/at/analyse`); }}>
            Aller à l'analyse
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <h1 style={{ fontSize: 22, fontWeight: 700, color: '#1B2B4B' }}>Historique des Accidents de Travail</h1>
          </div>
          <Badge className={isSoufflage ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}>
            {isSoufflage ? 'Soufflage' : 'Détergent'}
          </Badge>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-end mb-6">
          <div><Label className="text-xs">Date début</Label><Input type="date" className="w-40" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} /></div>
          <div><Label className="text-xs">Date fin</Label><Input type="date" className="w-40" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} /></div>
          <div>
            <Label className="text-xs">Gravité</Label>
            <Select value={filterGravite} onValueChange={setFilterGravite}>
              <SelectTrigger className="w-40"><SelectValue placeholder="Toutes" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les gravités</SelectItem>
                {GRAVITES.map(g => <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          
        </div>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Numéro</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Employé</TableHead>
                  <TableHead>Poste</TableHead>
                  <TableHead>{isSoufflage ? 'Machine' : 'Ligne'}</TableHead>
                  <TableHead>Nature blessure</TableHead>
                  <TableHead>Gravité</TableHead>
                  <TableHead>Jours arrêt</TableHead>
                  <TableHead>Statut enquête</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">Chargement…</TableCell></TableRow>
                ) : filteredAccidents.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                    <div className="flex flex-col items-center gap-3">
                      <AlertTriangle className="h-10 w-10 opacity-30" />
                      <p>Aucun accident déclaré sur cette période</p>
                      <Button variant="default" className="mt-2" onClick={() => navigate(`${prefix}/at/declaration`)}>
                        Déclarer le premier AT
                      </Button>
                    </div>
                  </TableCell></TableRow>
                ) : filteredAccidents.map((a) => {
                  const joursArret = (a.jours_arret_previsionnels || a.jours_arret || 0);
                  return (
                    <TableRow key={a.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="font-bold" onClick={() => setDetailAccident(a)}>{a.numero_accident}</TableCell>
                      <TableCell>{a.date_accident ? format(new Date(a.date_accident + 'T00:00:00'), 'dd/MM/yyyy') : '—'}</TableCell>
                      <TableCell className="font-medium">{getEmpName(a.employe_id)}</TableCell>
                      <TableCell className="text-muted-foreground">{getEmpPost(a.employe_id)}</TableCell>
                      <TableCell>{getLocName(a)}</TableCell>
                      <TableCell className="text-xs">{a.nature_blessure || '—'}</TableCell>
                      <TableCell><Badge variant="outline" className={getGraviteColor(a.gravite)}>{getGraviteLabel(a.gravite)}</Badge></TableCell>
                      <TableCell className={`text-center ${joursArret > 0 ? 'font-bold text-destructive' : 'text-muted-foreground'}`}>{joursArret}</TableCell>
                      <TableCell><Badge variant="outline" className={getStatutBadge(a.statut_enquete)}>{getStatutLabel(a.statut_enquete)}</Badge></TableCell>
                      <TableCell>
                        <div className="flex gap-1 justify-center">
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDetailAccident(a)} title="Voir"><Eye className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => navigate(`${prefix}/at/analyse`)} title="Analyser"><Pencil className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => exportDeclarationATPDF(a, employees, lignes as any, posts)} title="PDF"><FileText className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => setDeleteId(a.id)} title="Supprimer"><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Delete confirmation */}
        <Dialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>Confirmer la suppression</DialogTitle><DialogDescription>Cette action est irréversible.</DialogDescription></DialogHeader>
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="outline" onClick={() => setDeleteId(null)}>Annuler</Button>
              <Button variant="destructive" onClick={() => deleteId && deleteMutation.mutate(deleteId)}>Supprimer</Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Detail modal */}
        {detailView}
      </main>
    </div>
  );
}
