import { useState, useMemo } from 'react';
import { Layout } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Package, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export default function SuiviConditionnementPage() {
  const { employees } = useHRStore();
  const [filterProduit, setFilterProduit] = useState('all');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);

  const { data: produits = [] } = useQuery({
    queryKey: ['produits', 'detergents'],
    queryFn: async () => {
      const { data } = await supabase.from('produits').select('*').eq('unite', 'detergents');
      return data || [];
    },
  });

  const { data: controles = [] } = useQuery({
    queryKey: ['controles_conditionnement', 'detergents'],
    queryFn: async () => {
      const { data } = await supabase.from('controles_conditionnement').select('*').eq('unite', 'detergents').order('date_controle', { ascending: false });
      return data || [];
    },
  });

  // Contenances from products
  const contenances = useMemo(() => {
    const set = new Set<string>();
    controles.forEach(c => { if (c.contenance) set.add(c.contenance); });
    return Array.from(set).sort();
  }, [controles]);

  const [filterContenance, setFilterContenance] = useState('all');

  const filtered = useMemo(() => {
    return controles.filter(c => {
      // Only show final results (exclude en_cours)
      if (c.statut === 'en_cours') return false;
      if (filterProduit !== 'all' && c.produit_id !== filterProduit) return false;
      if (filterContenance !== 'all' && c.contenance !== filterContenance) return false;
      if (filterDateFrom && c.date_controle < filterDateFrom) return false;
      if (filterDateTo && c.date_controle > filterDateTo) return false;
      return true;
    });
  }, [controles, filterProduit, filterContenance, filterDateFrom, filterDateTo]);

  const empName = (id: string) => {
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : '—';
  };

  const prodName = (id: string) => produits.find(p => p.id === id)?.nom || '—';

  const detail = detailId ? controles.find(c => c.id === detailId) : null;

  return (
    <Layout title="">
      <div className="space-y-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Package className="h-6 w-6" /> Suivi Conditionnement — Détergent
        </h1>

        {/* Filters */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <Label className="text-xs">Produit</Label>
            <Select value={filterProduit} onValueChange={setFilterProduit}>
              <SelectTrigger><SelectValue placeholder="Tous les produits" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les produits</SelectItem>
                {produits.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Contenance</Label>
            <Select value={filterContenance} onValueChange={setFilterContenance}>
              <SelectTrigger><SelectValue placeholder="Toutes les contenances" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les contenances</SelectItem>
                {contenances.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div><Label className="text-xs">Date début</Label><Input type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} /></div>
          <div><Label className="text-xs">Date fin</Label><Input type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} /></div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <Card><CardContent className="pt-4 text-center">
            <p className="text-xs text-muted-foreground">Total contrôles finalisés</p>
            <p className="text-2xl font-bold">{filtered.length}</p>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <p className="text-xs text-muted-foreground">Conformes</p>
            <p className="text-2xl font-bold text-emerald-600">{filtered.filter(c => c.statut === 'conforme').length}</p>
          </CardContent></Card>
          <Card><CardContent className="pt-4 text-center">
            <p className="text-xs text-muted-foreground">Non conformes</p>
            <p className="text-2xl font-bold text-destructive">{filtered.filter(c => c.statut !== 'conforme').length}</p>
          </CardContent></Card>
        </div>

        {/* Table */}
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Produit</TableHead>
                <TableHead>Contenance</TableHead>
                <TableHead>Lot</TableHead>
                <TableHead>Responsable CQ</TableHead>
                <TableHead>Palettes</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Aucun contrôle de conditionnement</TableCell></TableRow>
              ) : filtered.map(c => (
                <TableRow key={c.id}>
                  <TableCell>{format(parseISO(c.date_controle), 'dd/MM/yyyy')}</TableCell>
                  <TableCell className="font-medium">{prodName(c.produit_id)}</TableCell>
                  <TableCell>{c.contenance}</TableCell>
                  <TableCell>{c.lot || '—'}</TableCell>
                  <TableCell>{empName(c.responsable_cq_id)}</TableCell>
                  <TableCell>{c.nombre_palette || 0}</TableCell>
                  <TableCell>
                    <Badge className={c.statut === 'conforme' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}>
                      {c.statut === 'conforme' ? 'Conforme' : 'Non conforme'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button size="sm" variant="ghost" onClick={() => setDetailId(c.id)}><Eye className="h-3 w-3" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        {/* Detail dialog */}
        <Dialog open={!!detail} onOpenChange={() => setDetailId(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Détail du contrôle</DialogTitle></DialogHeader>
            {detail && (
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-muted-foreground">Date :</span> {format(parseISO(detail.date_controle), 'dd/MM/yyyy')}</div>
                  <div><span className="text-muted-foreground">Produit :</span> {prodName(detail.produit_id)}</div>
                  <div><span className="text-muted-foreground">Contenance :</span> {detail.contenance}</div>
                  <div><span className="text-muted-foreground">Lot :</span> {detail.lot || '—'}</div>
                  <div><span className="text-muted-foreground">DLC :</span> {detail.dlc || '—'}</div>
                  <div><span className="text-muted-foreground">Palettes :</span> {detail.nombre_palette || 0}</div>
                  <div><span className="text-muted-foreground">Responsable :</span> {empName(detail.responsable_cq_id)}</div>
                  <div><span className="text-muted-foreground">Heure début :</span> {detail.heure_debut_production || '—'}</div>
                  <div><span className="text-muted-foreground">Heure fin :</span> {detail.heure_fin_production || '—'}</div>
                </div>
                <Badge className={detail.statut === 'conforme' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}>
                  {detail.statut === 'conforme' ? 'Conforme' : 'Non conforme'}
                </Badge>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
}
