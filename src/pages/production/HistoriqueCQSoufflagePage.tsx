import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Eye, FileText, CheckCircle2, XCircle, BarChart3, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { generateCQSoufflagePDF } from '@/utils/pdfCQSoufflage';

interface Machine { id: string; nom: string; indice_machine: string | null; }
interface Produit { id: string; nom: string; reference: string | null; }
interface ControleRow {
  id: string;
  date_controle: string;
  heure_debut_production: string | null;
  heure_fin_production: string | null;
  produit_id: string;
  machine_id: string;
  lot: string | null;
  preforme: string | null;
  nb_galons: number;
  controleur_id: string;
  reference: string | null;
  page_number: number;
  samples: any;
  contenance_value: string | null;
  total_c: number;
  total_nc: number;
  total_na: number;
  statut: string;
  observations: string | null;
}

const ECHANTILLONS = ['C1','C2','C3','C4','C5','C6','C7','C8','C9','C10','C11','C12','C13','C14'];

export default function HistoriqueCQSoufflagePage() {
  const { employees } = useHRStore();
  const [controles, setControles] = useState<ControleRow[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedControle, setSelectedControle] = useState<ControleRow | null>(null);

  // Filters
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [filterMachine, setFilterMachine] = useState('all');
  const [filterProduit, setFilterProduit] = useState('all');
  const [filterResultat, setFilterResultat] = useState('all');
  const [filterControleur, setFilterControleur] = useState('all');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [cRes, mRes, pRes] = await Promise.all([
        supabase.from('controles_qualite_soufflage').select('*').eq('unite', 'soufflage').order('date_controle', { ascending: false }),
        supabase.from('machines').select('id, nom, indice_machine').eq('unite', 'soufflage'),
        supabase.from('produits').select('id, nom, reference').eq('unite', 'soufflage'),
      ]);
      if (cRes.data) setControles(cRes.data as any);
      if (mRes.data) setMachines(mRes.data);
      if (pRes.data) setProduits(pRes.data);
      setLoading(false);
    };
    load();
  }, []);

  const filtered = useMemo(() => {
    return controles.filter(c => {
      if (dateDebut && c.date_controle < dateDebut) return false;
      if (dateFin && c.date_controle > dateFin) return false;
      if (filterMachine !== 'all' && c.machine_id !== filterMachine) return false;
      if (filterProduit !== 'all' && c.produit_id !== filterProduit) return false;
      if (filterResultat === 'conforme' && c.statut !== 'conforme') return false;
      if (filterResultat === 'non_conforme' && c.statut !== 'non_conforme') return false;
      if (filterControleur !== 'all' && c.controleur_id !== filterControleur) return false;
      return true;
    });
  }, [controles, dateDebut, dateFin, filterMachine, filterProduit, filterResultat, filterControleur]);


  const getMachineName = (id: string) => machines.find(m => m.id === id)?.nom || '—';
  const getProduitName = (id: string) => produits.find(p => p.id === id)?.nom || '—';
  const getControleurName = (id: string) => {
    const emp = employees.find(e => e.id === id);
    return emp ? `${emp.firstName} ${emp.lastName}` : '—';
  };

  const handleExportPDF = (c: ControleRow) => {
    generateCQSoufflagePDF({
      date: c.date_controle,
      heureDebut: c.heure_debut_production || '',
      heureFin: c.heure_fin_production || '',
      produit: getProduitName(c.produit_id),
      machine: getMachineName(c.machine_id),
      lot: c.lot || '',
      preforme: c.preforme || '',
      nbGalons: c.nb_galons,
      controleur: getControleurName(c.controleur_id),
      reference: c.reference || '',
      pageNumber: c.page_number,
      grid: c.samples?.grid || {},
      obsGrid: c.samples?.obsGrid || {},
      contenanceValue: c.contenance_value || '',
      results: {
        totalC: c.total_c,
        totalNC: c.total_nc,
        isConforme: c.statut === 'conforme',
        ncDetails: [],
      },
    });
  };

  const getCellColor = (val: string) => {
    if (val === 'C') return 'bg-green-500 text-white';
    if (val === 'NC') return 'bg-red-500 text-white';
    return 'bg-muted/20';
  };

  

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <main className="flex-1 ml-0 lg:ml-60 p-4 md:p-6 space-y-6">
        <h1 className="text-2xl font-bold text-foreground">Historique — Contrôles Qualité Soufflage</h1>

        {/* KPI Cards removed per user request */}

        {/* Filters */}
        <Card>
          <CardContent className="pt-4">
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              <div><Label className="text-xs">Date début</Label><Input type="date" value={dateDebut} onChange={e => setDateDebut(e.target.value)} /></div>
              <div><Label className="text-xs">Date fin</Label><Input type="date" value={dateFin} onChange={e => setDateFin(e.target.value)} /></div>
              <div>
                <Label className="text-xs">Machine</Label>
                <Select value={filterMachine} onValueChange={setFilterMachine}>
                  <SelectTrigger><SelectValue placeholder="Toutes les machines" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les machines</SelectItem>
                    {machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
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
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent className="pt-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>H. début</TableHead>
                  <TableHead>H. fin</TableHead>
                  <TableHead>Produit</TableHead>
                  <TableHead>Machine</TableHead>
                  <TableHead>Lot</TableHead>
                  <TableHead>Préforme</TableHead>
                  <TableHead className="text-center">Galons</TableHead>
                  <TableHead className="text-center">C</TableHead>
                  <TableHead className="text-center">NC</TableHead>
                  <TableHead>Résultat</TableHead>
                  <TableHead>Contrôleur</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={13} className="text-center py-8 text-muted-foreground">Chargement...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={13} className="text-center py-8 text-muted-foreground">Aucun contrôle trouvé</TableCell></TableRow>
                ) : filtered.map(c => (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs">{format(new Date(c.date_controle), 'dd/MM/yyyy')}</TableCell>
                    <TableCell className="text-xs">{c.heure_debut_production || '—'}</TableCell>
                    <TableCell className="text-xs">{c.heure_fin_production || '—'}</TableCell>
                    <TableCell className="text-xs">{getProduitName(c.produit_id)}</TableCell>
                    <TableCell className="text-xs">{getMachineName(c.machine_id)}</TableCell>
                    <TableCell className="text-xs">{c.lot || '—'}</TableCell>
                    <TableCell className="text-xs">{c.preforme || '—'}</TableCell>
                    <TableCell className="text-xs text-center">{c.nb_galons}</TableCell>
                    <TableCell className="text-xs text-center font-bold text-green-600">{c.total_c}</TableCell>
                    <TableCell className="text-xs text-center font-bold text-red-600">{c.total_nc}</TableCell>
                    <TableCell>
                      <Badge className={c.statut === 'conforme' ? 'bg-green-100 text-green-800 hover:bg-green-100' : 'bg-orange-100 text-orange-800 hover:bg-orange-100'}>
                        {c.statut === 'conforme' ? '✅ Conforme' : '⚠️ À améliorer'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{getControleurName(c.controleur_id)}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedControle(c)}><Eye className="h-3.5 w-3.5" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => handleExportPDF(c)}><FileText className="h-3.5 w-3.5" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Detail Dialog */}
        <Dialog open={!!selectedControle} onOpenChange={() => setSelectedControle(null)}>
          <DialogContent className="max-w-[95vw] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Détail du contrôle — {selectedControle && format(new Date(selectedControle.date_controle), 'dd/MM/yyyy', { locale: fr })}</DialogTitle>
            </DialogHeader>
            {selectedControle && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                  <div><span className="text-muted-foreground">Machine :</span> <strong>{getMachineName(selectedControle.machine_id)}</strong></div>
                  <div><span className="text-muted-foreground">Produit :</span> <strong>{getProduitName(selectedControle.produit_id)}</strong></div>
                  <div><span className="text-muted-foreground">Lot :</span> <strong>{selectedControle.lot || '—'}</strong></div>
                  <div><span className="text-muted-foreground">Contrôleur :</span> <strong>{getControleurName(selectedControle.controleur_id)}</strong></div>
                </div>

                {selectedControle.samples?.grid && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-primary text-primary-foreground">
                          <th className="px-2 py-1 text-left border border-border">Critère</th>
                          {ECHANTILLONS.map(e => <th key={e} className="px-1 py-1 text-center border border-border">{e}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(selectedControle.samples.grid).map(([critere, echantillons]: [string, any]) => (
                          <tr key={critere}>
                            <td className="px-2 py-1 border border-border font-medium text-xs">
                              {critere === '__contenance__' ? `Contenance: ${selectedControle.contenance_value || ''}` : critere}
                            </td>
                            {ECHANTILLONS.map(ech => (
                              <td key={ech} className={`border border-border text-center text-xs font-bold py-1 ${getCellColor(echantillons[ech] || '')}`}>
                                {echantillons[ech] || '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex gap-4 items-center">
                  <Badge className="bg-green-100 text-green-800">C: {selectedControle.total_c}</Badge>
                  <Badge className="bg-red-100 text-red-800">NC: {selectedControle.total_nc}</Badge>
                  <Badge className={selectedControle.statut === 'conforme' ? 'bg-green-600 text-white' : 'bg-orange-500 text-white'}>
                    {selectedControle.statut === 'conforme' ? '✅ CONFORME' : '⚠️ À AMÉLIORER'}
                  </Badge>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
