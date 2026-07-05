import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { useUnite } from '@/contexts/UniteContext';
import { AppSidebar } from '@/components/AppSidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Save, FileText, Plus, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { generateCQSoufflagePDF } from '@/utils/pdfCQSoufflage';

type CellValue = '' | 'C' | 'NC' | 'NA';

const ECHANTILLONS = ['C1','C2','C3','C4','C5','C6','C7','C8','C9','C10','C11','C12','C13','C14'];

const CRITERES_SPECIFICATIONS = [
  'Emballage propre',
  'Stable',
  'Sans déformation',
  'Non troué',
  'Sans bavure',
  'Bonne répartition matière',
  'Couleur uniforme',
  'Absence de tache blanche ou foncé',
  'Absence des nuances blanchâtre grisâtre ou jaunâtre',
  'Couleur poignet rouge',
  'Pas de déformation persistante',
];

const CRITERES_RESISTANCE = [
  'Assemblage poignet',
  'Mise en sac',
  'Palettisation',
];


interface Machine { id: string; nom: string; indice_machine: string | null; }
interface Produit { id: string; nom: string; reference: string | null; }

export default function ControleQualiteSoufflagePage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { employees, posts, processes } = useHRStore();

  // Form state
  const [dateControle, setDateControle] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [heureDebut, setHeureDebut] = useState('');
  const [heureFin, setHeureFin] = useState('');
  const [produitId, setProduitId] = useState('');
  const [machineId, setMachineId] = useState('');
  const [lot, setLot] = useState('');
  const [preforme, setPreforme] = useState('');
  const [nbGalons, setNbGalons] = useState(0);
  const [controleurId, setControleurId] = useState('');
  const [reference, setReference] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [contenanceValue, setContenanceValue] = useState('');
  const [observations, setObservations] = useState('');

  // Data
  const [machines, setMachines] = useState<Machine[]>([]);
  const [produits, setProduits] = useState<Produit[]>([]);
  const [saving, setSaving] = useState(false);

  // Grid: { [critere]: { [echantillon]: CellValue } }
  const allCriteres = useMemo(() => [
    ...CRITERES_SPECIFICATIONS,
    ...CRITERES_RESISTANCE,
  ], []);

  const [grid, setGrid] = useState<Record<string, Record<string, CellValue>>>(() => {
    const g: Record<string, Record<string, CellValue>> = {};
    allCriteres.forEach(c => {
      g[c] = {};
      ECHANTILLONS.forEach(e => { g[c][e] = ''; });
    });
    return g;
  });

  const [obsGrid, setObsGrid] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = {};
    allCriteres.forEach(c => { o[c] = ''; });
    return o;
  });

  useEffect(() => {
    const loadData = async () => {
      const [mRes, pRes] = await Promise.all([
        supabase.from('machines').select('id, nom, indice_machine').eq('unite', 'soufflage'),
        supabase.from('produits').select('id, nom, reference').eq('unite', 'soufflage'),
      ]);
      if (mRes.data) setMachines(mRes.data);
      if (pRes.data) setProduits(pRes.data);
    };
    loadData();
  }, []);

  const toggleCell = useCallback((critere: string, echantillon: string) => {
    setGrid(prev => {
      const current = prev[critere]?.[echantillon] || '';
      const next: CellValue =
        current === '' ? 'C' :
        current === 'C' ? 'NC' :
        current === 'NC' ? 'NA' : '';
      return { ...prev, [critere]: { ...prev[critere], [echantillon]: next } };
    });
  }, []);

  // Auto-compute results
  const results = useMemo(() => {
    let totalC = 0, totalNC = 0, totalNA = 0;
    const ncDetails: { critere: string; echantillons: string[] }[] = [];

    allCriteres.forEach(critere => {
      const row = grid[critere] || {};
      const ncEch: string[] = [];
      ECHANTILLONS.forEach(ech => {
        const v = row[ech];
        if (v === 'C') totalC++;
        else if (v === 'NC') { totalNC++; ncEch.push(ech); }
        else if (v === 'NA') totalNA++;
      });
      if (ncEch.length > 0) ncDetails.push({ critere, echantillons: ncEch });
    });

    return { totalC, totalNC, totalNA, ncDetails, isConforme: totalNC === 0 };
  }, [grid, allCriteres]);

  const resetForm = () => {
    setHeureDebut(''); setHeureFin(''); setProduitId(''); setMachineId('');
    setLot(''); setPreforme(''); setNbGalons(0); setControleurId('');
    setReference(''); setPageNumber(1); setContenanceValue(''); setObservations('');
    setDateControle(format(new Date(), 'yyyy-MM-dd'));
    const g: Record<string, Record<string, CellValue>> = {};
    allCriteres.forEach(c => { g[c] = {}; ECHANTILLONS.forEach(e => { g[c][e] = ''; }); });
    setGrid(g);
    const o: Record<string, string> = {};
    allCriteres.forEach(c => { o[c] = ''; });
    setObsGrid(o);
  };

  const handleSave = async () => {
    if (!produitId || !machineId || !controleurId) {
      toast({ title: 'Champs obligatoires', description: 'Produit, Machine et Contrôleur sont requis.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('controles_qualite_soufflage').insert({
      date_controle: dateControle,
      heure_debut_production: heureDebut || null,
      heure_fin_production: heureFin || null,
      produit_id: produitId,
      machine_id: machineId,
      lot: lot || null,
      preforme: preforme || null,
      nb_galons: nbGalons,
      controleur_id: controleurId,
      reference: reference || null,
      page_number: pageNumber,
      samples: { grid, obsGrid, contenanceValue },
      contenance_value: contenanceValue || null,
      total_c: results.totalC,
      total_nc: results.totalNC,
      total_na: results.totalNA,
      statut: results.isConforme ? 'conforme' : 'non_conforme',
      observations: observations || null,
      unite: 'soufflage',
    });
    setSaving(false);
    if (error) {
      toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Contrôle enregistré', description: 'Le contrôle qualité a été sauvegardé avec succès.' });
    }
  };

  const handleExportPDF = () => {
    const machineName = machines.find(m => m.id === machineId)?.nom || '';
    const produitName = produits.find(p => p.id === produitId)?.nom || '';
    const controleurName = employees.find(e => e.id === controleurId)
      ? `${employees.find(e => e.id === controleurId)!.firstName} ${employees.find(e => e.id === controleurId)!.lastName}`
      : '';
    generateCQSoufflagePDF({
      date: dateControle,
      heureDebut, heureFin,
      produit: produitName,
      machine: machineName,
      lot, preforme,
      nbGalons,
      controleur: controleurName,
      reference, pageNumber,
      grid, obsGrid,
      contenanceValue,
      results,
    });
  };

  const handleCreerNC = () => {
    navigate('/soufflage/production/nc', {
      state: {
        prefill: {
          date: dateControle,
          machineId,
          produitId,
          description: results.ncDetails.map(d => `${d.critere}: ${d.echantillons.join(', ')}`).join(' | '),
        }
      }
    });
  };

  const getCellStyle = (val: CellValue) => {
    if (val === 'C') return 'bg-green-500 text-white font-bold';
    if (val === 'NC') return 'bg-red-500 text-white font-bold';
    if (val === 'NA') return 'bg-gray-400 text-white font-bold';
    return 'bg-muted/30 text-muted-foreground hover:bg-muted/50';
  };

  const renderCriteriaSection = (title: string, criteres: string[], categoryIndex: number) => (
    <>
      <tr>
        <td colSpan={ECHANTILLONS.length + 2} className="bg-primary/10 font-semibold text-sm px-3 py-2 text-primary border border-border">
          {title}
        </td>
      </tr>
      {criteres.map((critere, idx) => (
        <tr key={critere} className={idx % 2 === 0 ? 'bg-background' : 'bg-muted/20'}>
          <td className="text-xs px-2 py-1.5 border border-border whitespace-nowrap font-medium min-w-[220px]">
            {critere}
          </td>
          {ECHANTILLONS.map(ech => (
            <td key={ech} className="border border-border p-0 text-center">
              <button
                type="button"
                onClick={() => toggleCell(critere, ech)}
                className={`w-full h-8 text-xs font-bold transition-colors ${getCellStyle(grid[critere]?.[ech] || '')}`}
              >
                {grid[critere]?.[ech] || '—'}
              </button>
            </td>
          ))}
          <td className="border border-border p-0">
            <input
              type="text"
              value={obsGrid[critere] || ''}
              onChange={e => setObsGrid(p => ({ ...p, [critere]: e.target.value }))}
              className="w-full h-8 text-xs px-1 bg-transparent border-0 focus:outline-none"
              placeholder="..."
            />
          </td>
        </tr>
      ))}
    </>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <main className="flex-1 ml-0 lg:ml-60 p-4 md:p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Contrôle Qualité Journalier — Soufflage NIVEAU 1</h1>
            <p className="text-sm text-muted-foreground mt-1">Fiche de contrôle qualité des produits soufflés</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={resetForm}><Plus className="h-4 w-4 mr-1" />Nouveau contrôle</Button>
            <Button variant="outline" onClick={handleExportPDF}><FileText className="h-4 w-4 mr-1" />Exporter PDF</Button>
            <Button onClick={handleSave} disabled={saving}><Save className="h-4 w-4 mr-1" />{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
          </div>
        </div>

        {/* Header form */}
        <Card>
          <CardHeader><CardTitle className="text-base">Informations du contrôle</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div><Label>Date</Label><Input type="date" value={dateControle} onChange={e => setDateControle(e.target.value)} /></div>
              <div><Label>Heure début production</Label><Input type="time" value={heureDebut} onChange={e => setHeureDebut(e.target.value)} /></div>
              <div><Label>Heure fin production</Label><Input type="time" value={heureFin} onChange={e => setHeureFin(e.target.value)} /></div>
              <div>
                <Label>Désignation produit</Label>
                <Select value={produitId} onValueChange={setProduitId}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un produit" /></SelectTrigger>
                  <SelectContent>{produits.map(p => <SelectItem key={p.id} value={p.id}>{p.nom}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Machine</Label>
                <Select value={machineId} onValueChange={setMachineId}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner une machine" /></SelectTrigger>
                  <SelectContent>{machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}{m.indice_machine ? ` (${m.indice_machine})` : ''}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Lot</Label><Input value={lot} onChange={e => setLot(e.target.value)} placeholder="N° de lot" /></div>
              <div><Label>Préforme</Label><Input value={preforme} onChange={e => setPreforme(e.target.value)} placeholder="Type de préforme" /></div>
              <div>
                <Label>Contrôleur initial</Label>
                {(() => {
                  const cqEmployees = employees.filter(emp => {
                    const post = posts.find(p => p.id === emp.postId);
                    const process = post ? processes.find(pr => pr.id === post.processId) : null;
                    return process?.name?.toLowerCase().includes('contrôle qualité') || process?.name?.toLowerCase().includes('controle qualite') || post?.name?.toLowerCase().includes('contrôle qualité') || post?.name?.toLowerCase().includes('controle qualite');
                  });
                  return (
                    <Select value={controleurId} onValueChange={setControleurId}>
                      <SelectTrigger><SelectValue placeholder="Sélectionner un contrôleur" /></SelectTrigger>
                      <SelectContent>
                        {cqEmployees.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-muted-foreground">Aucun contrôleur qualité disponible</div>
                        ) : cqEmployees.map(emp => (
                          <SelectItem key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  );
                })()}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Control grid */}
        <Card>
          <CardHeader><CardTitle className="text-base">Tableau de contrôle</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-primary text-primary-foreground">
                  <th className="px-2 py-2 text-left border border-border min-w-[220px]">Critère</th>
                  {ECHANTILLONS.map(e => (
                    <th key={e} className="px-1 py-2 text-center border border-border w-[50px]">{e}</th>
                  ))}
                  <th className="px-2 py-2 text-left border border-border min-w-[100px]">Obs.</th>
                </tr>
              </thead>
              <tbody>
                {renderCriteriaSection('Catégorie 1 — Spécifications (Intégrité et aspect visuel)', CRITERES_SPECIFICATIONS, 1)}

                {renderCriteriaSection('Catégorie 2 — Résistance manuelle (test écrasement)', CRITERES_RESISTANCE, 2)}
              </tbody>
            </table>

            <p className="text-xs text-muted-foreground mt-2">
              Cliquez sur une cellule : <span className="text-green-600 font-bold">C</span> (Conforme) → <span className="text-red-600 font-bold">NC</span> (Non Conforme) → <span className="text-gray-600 font-bold">NA</span> (Non Applicable) → vide
            </p>
          </CardContent>
        </Card>


        {/* Auto results */}
        <Card>
          <CardHeader><CardTitle className="text-base">Résultats automatiques</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-lg bg-green-50 border border-green-200 text-center">
                <p className="text-2xl font-bold text-green-700">{results.totalC}</p>
                <p className="text-xs text-green-600">Total C (Conforme)</p>
              </div>
              <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-center">
                <p className="text-2xl font-bold text-red-700">{results.totalNC}</p>
                <p className="text-xs text-red-600">Total NC (Non Conforme)</p>
              </div>
              <div className="p-4 rounded-lg bg-gray-50 border border-gray-200 text-center">
                <p className="text-2xl font-bold text-gray-700">{results.totalNA}</p>
                <p className="text-xs text-gray-600">Total NA (Non Applicable)</p>
              </div>
              <div className={`p-4 rounded-lg border text-center ${results.isConforme ? 'bg-green-50 border-green-300' : 'bg-orange-50 border-orange-300'}`}>
                {results.isConforme ? (
                  <><CheckCircle2 className="h-8 w-8 text-green-600 mx-auto" /><p className="text-sm font-bold text-green-700 mt-1">CONFORME</p></>
                ) : (
                  <><AlertTriangle className="h-8 w-8 text-orange-600 mx-auto" /><p className="text-sm font-bold text-orange-700 mt-1">À AMÉLIORER</p></>
                )}
              </div>
            </div>

            {results.ncDetails.length > 0 && (
              <div className="mt-4">
                <h4 className="text-sm font-semibold text-red-700 mb-2">Détail des non-conformités :</h4>
                <ul className="text-sm space-y-1">
                  {results.ncDetails.map((d, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
                      <span><strong>{d.critere}</strong> — Échantillons : {d.echantillons.join(', ')}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!results.isConforme && (
              <Button variant="destructive" onClick={handleCreerNC} className="mt-2">
                <AlertTriangle className="h-4 w-4 mr-1" />Créer une déclaration NC
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Observations */}
        <Card>
          <CardContent className="pt-6">
            <Label>Observations générales</Label>
            <textarea
              value={observations}
              onChange={e => setObservations(e.target.value)}
              className="w-full mt-2 p-3 border rounded-md text-sm bg-background min-h-[80px]"
              placeholder="Observations complémentaires..."
            />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
