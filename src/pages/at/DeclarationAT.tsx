import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { AppSidebar } from '@/components/AppSidebar';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { AlertTriangle, FileText } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { Post, Employee } from '@/types/hr';
import { exportDeclarationATPDF } from '@/utils/pdfAccidentISO';

const NATURES_DETERGENT = [
  'Brûlure chimique (contact produit détergent / acide / base)',
  'Irritation cutanée / allergie', 'Intoxication par inhalation de vapeurs',
  'Brûlure thermique', 'Coupure / lacération', 'Contusion / ecchymose',
  'Entorse / foulure', 'Fracture', 'Projection dans les yeux (produit chimique)',
  'Chute de plain-pied', 'Chute de hauteur', 'Écrasement / coincement machine',
  'Électrocution', 'Lombalgie / TMS', 'Autre',
];
const NATURES_SOUFFLAGE = [
  'Brûlure thermique (contact moule chaud / préforme chaude)',
  'Brûlure par air comprimé', 'Écrasement / coincement par machine soufflage',
  'Écrasement / coincement par moule', 'Coupure / lacération par ébavurage',
  'Projection de matière plastique', 'Chute de plain-pied (sol glissant / encombré)',
  'Chute de hauteur', 'Contusion / ecchymose', 'Entorse / foulure', 'Fracture',
  'Lombalgie / TMS (port de charges lourdes — moules / palettes)',
  'Troubles respiratoires (inhalation vapeurs plastique)', 'Électrocution',
  'Blessure aux yeux (projection)', 'Autre',
];
const ZONES_DETERGENT = ['Atelier', 'Ligne de production', 'Zone de stockage', 'Bureau', 'Vestiaires', 'Parking', 'Autre'];
const ZONES_SOUFFLAGE = ['Zone soufflage', 'Zone moules', 'Zone préformes', 'Zone palettisation', 'Zone stockage', 'Atelier maintenance', 'Bureau', 'Parking', 'Autre'];
const PARTIES_CORPS = ['Tête','Yeux','Cou','Épaule','Bras','Coude','Avant-bras','Poignet','Main','Doigts','Dos','Thorax','Abdomen','Hanche','Cuisse','Genou','Jambe','Cheville','Pied','Plusieurs zones'];

const GRAVITES = [
  { value: 'sans_arret', label: 'Sans arrêt de travail (premiers soins)', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { value: 'avec_arret_court', label: 'Avec arrêt court (< 7 jours)', color: 'bg-orange-100 text-orange-800 border-orange-300' },
  { value: 'avec_arret_long', label: 'Avec arrêt long (≥ 7 jours)', color: 'bg-red-100 text-red-800 border-red-300' },
  { value: 'grave_mortel', label: 'Accident grave / Mortel', color: 'bg-red-200 text-red-900 border-red-500' },
];

const getGraviteColor = (g: string) => GRAVITES.find(x => x.value === g)?.color || 'bg-muted text-muted-foreground';
const getGraviteLabel = (g: string) => GRAVITES.find(x => x.value === g)?.label || g;

const SectionTitle = ({ icon, title }: { icon: string; title: string }) => (
  <div className="flex items-center gap-3 mb-5">
    <div style={{ width: 4, height: 28, backgroundColor: '#1B2B4B', borderRadius: 2 }} />
    <span style={{ fontSize: 15, fontWeight: 700, color: '#1B2B4B' }}>{icon} {title}</span>
  </div>
);

export default function DeclarationAT() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { employees, posts } = useHRStore();
  const { unite: authUnite } = useAuth();
  const u = authUnite || 'detergents';
  const isSoufflage = u === 'soufflage';
  const prefix = isSoufflage ? '/soufflage' : '';

  const [form, setForm] = useState({
    employeId: '', dateAccident: format(new Date(), 'yyyy-MM-dd'), heureAccident: '',
    lieu: '', ligneId: '', machineId: '', activiteMoment: '', description: '',
    equipementImplique: '', natureBlessure: '', partieCorps: '', soins: '',
    gravite: 'sans_arret', joursArretPrevisionnels: 0, joursArretReels: 0,
    hospitalisation: 'non', epiPortes: 'oui', epiManquants: '',
  });

  const { data: accidents = [] } = useQuery({
    queryKey: ['accidents', u],
    queryFn: async () => {
      const { data } = await supabase.from('accidents').select('numero_accident').eq('unite', u);
      return data || [];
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

  const NATURES = isSoufflage ? NATURES_SOUFFLAGE : NATURES_DETERGENT;
  const ZONES = isSoufflage ? ZONES_SOUFFLAGE : ZONES_DETERGENT;

  const postMap = useMemo(() => {
    const m: Record<string, Post> = {};
    posts.forEach(p => { m[p.id] = p; });
    return m;
  }, [posts]);

  const generateNumero = () => {
    const year = new Date().getFullYear();
    const count = accidents.filter(a => a.numero_accident?.startsWith(`ACC-${year}`)).length + 1;
    return `ACC-${year}-${String(count).padStart(5, '0')}`;
  };

  const selectedEmp = employees.find(e => e.id === form.employeId);
  const selectedPost = selectedEmp ? postMap[selectedEmp.postId] : null;
  const descLength = form.description.length;
  const hasArret = form.gravite !== 'sans_arret';
  const canSave = form.employeId && form.dateAccident && form.description.length >= 50;

  const saveMutation = useMutation({
    mutationFn: async () => {
      // Re-fetch latest count to avoid duplicate numero_accident on concurrent saves
      const year = new Date().getFullYear();
      const { data: existing } = await supabase
        .from('accidents')
        .select('numero_accident')
        .eq('unite', u)
        .like('numero_accident', `ACC-${year}-%`);
      const nextNum = (existing?.length || 0) + 1;
      const numero = `ACC-${year}-${String(nextNum).padStart(5, '0')}`;

      const payload: any = {
        numero_accident: numero,
        employe_id: form.employeId,
        date_accident: form.dateAccident,
        heure_accident: form.heureAccident || null,
        lieu: form.lieu || null,
        ligne_id: !isSoufflage ? (form.ligneId || null) : null,
        equipement_id: isSoufflage ? (form.machineId || null) : null,
        activite_moment: form.activiteMoment || null,
        description: form.description,
        equipement_implique: form.equipementImplique || null,
        nature_blessure: form.natureBlessure || null,
        partie_corps: form.partieCorps || null,
        soins: form.soins || null,
        gravite: form.gravite,
        jours_arret: form.joursArretPrevisionnels,
        jours_arret_previsionnels: form.joursArretPrevisionnels,
        jours_arret_reels: form.joursArretReels,
        hospitalisation: form.hospitalisation,
        epi_portes: form.epiPortes,
        epi_manquants: form.epiManquants || null,
        unite: u,
      };

      const { error } = await supabase.from('accidents').insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accidents', u] });
      toast({ title: 'Déclaration enregistrée avec succès' });
      navigate(`${prefix}/at/historique`);
    },
    onError: (e: any) => {
      console.error('AT save error:', e);
      toast({ title: 'Erreur', description: e.message || 'Échec enregistrement', variant: 'destructive' });
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-6 w-6" style={{ color: '#1B2B4B' }} />
            <h1 style={{ fontSize: 22, fontWeight: 700, color: '#1B2B4B' }}>Déclaration d'Accident de Travail</h1>
          </div>
          <Badge className={isSoufflage ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}>
            {isSoufflage ? 'Soufflage' : 'Détergent'}
          </Badge>
        </div>

        {/* Auto-generated number */}
        <div className="mb-6 p-4 rounded-lg text-center" style={{ backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE' }}>
          <p className="text-xs" style={{ color: '#6B7280' }}>Numéro auto-généré</p>
          <p className="font-mono text-xl font-bold" style={{ color: '#1B2B4B' }}>{generateNumero()}</p>
        </div>

        <div className="max-w-4xl mx-auto space-y-5">
          {/* Section A */}
          <Card style={{ borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', padding: 24 }}>
            <CardContent className="p-0 space-y-4">
              <SectionTitle icon="A" title="Informations générales" />
              <div>
                <Label>Employé victime *</Label>
                <Select value={form.employeId} onValueChange={v => setForm(f => ({ ...f, employeId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un employé" /></SelectTrigger>
                  <SelectContent>
                    {employees.map(e => (
                      <SelectItem key={e.id} value={e.id}>{e.lastName} {e.firstName} — {postMap[e.postId]?.name || ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Date de l'accident *</Label><Input type="date" value={form.dateAccident} onChange={e => setForm(f => ({ ...f, dateAccident: e.target.value }))} /></div>
                <div><Label>Heure *</Label><Input type="time" value={form.heureAccident} onChange={e => setForm(f => ({ ...f, heureAccident: e.target.value }))} /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Lieu de l'accident</Label>
                  <Input value={form.lieu} onChange={e => setForm(f => ({ ...f, lieu: e.target.value }))} placeholder="Ex: Atelier, bureau, parking..." />
                </div>
                {isSoufflage ? (
                  <div>
                    <Label>Machine impliquée</Label>
                    <Select value={form.machineId} onValueChange={v => setForm(f => ({ ...f, machineId: v }))}>
                      <SelectTrigger><SelectValue placeholder="Sélectionner une machine" /></SelectTrigger>
                      <SelectContent>{machines.map(m => <SelectItem key={m.id} value={m.id}>{m.nom}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div>
                    <Label>Ligne impliquée</Label>
                    <Select value={form.ligneId} onValueChange={v => setForm(f => ({ ...f, ligneId: v }))}>
                      <SelectTrigger><SelectValue placeholder="Sélectionner une ligne" /></SelectTrigger>
                      <SelectContent>{lignes.map(l => <SelectItem key={l.id} value={l.id}>{l.nom}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
              </div>
              <div>
                <Label>Activité exercée au moment de l'accident</Label>
                <Textarea value={form.activiteMoment} onChange={e => setForm(f => ({ ...f, activiteMoment: e.target.value }))} placeholder="Décrivez l'activité en cours" rows={4} className="min-h-[120px]" />
              </div>
            </CardContent>
          </Card>

          {/* Section B */}
          <Card style={{ borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', padding: 24 }}>
            <CardContent className="p-0 space-y-4">
              <SectionTitle icon="B" title="Description de l'accident" />
              <div>
                <Label>Description factuelle et détaillée * (min. 50 caractères)</Label>
                <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={5} placeholder="Décrivez les circonstances précises..." />
                <p className="text-xs mt-1" style={{ color: descLength < 50 ? '#DC2626' : '#9CA3AF' }}>{descLength}/50 caractères minimum</p>
              </div>
              <div>
                <Label>Équipement / Outillage impliqué (optionnel)</Label>
                <Input value={form.equipementImplique} onChange={e => setForm(f => ({ ...f, equipementImplique: e.target.value }))} placeholder="Optionnel" />
              </div>
            </CardContent>
          </Card>

          {/* Section C */}
          <Card style={{ borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', padding: 24 }}>
            <CardContent className="p-0 space-y-4">
              <SectionTitle icon="C" title="Conséquences" />
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Nature de la blessure</Label>
                  <Select value={form.natureBlessure} onValueChange={v => setForm(f => ({ ...f, natureBlessure: v }))}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner la nature" /></SelectTrigger>
                    <SelectContent>{NATURES.map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Partie du corps touchée</Label>
                  <Select value={form.partieCorps} onValueChange={v => setForm(f => ({ ...f, partieCorps: v }))}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner la partie" /></SelectTrigger>
                    <SelectContent>{PARTIES_CORPS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Gravité</Label>
                  <Select value={form.gravite} onValueChange={v => setForm(f => ({ ...f, gravite: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{GRAVITES.map(g => <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>)}</SelectContent>
                  </Select>
                  <Badge className={`mt-2 ${getGraviteColor(form.gravite)}`}>{getGraviteLabel(form.gravite)}</Badge>
                </div>
                <div>
                  <Label>Hospitalisation</Label>
                  <Select value={form.hospitalisation} onValueChange={v => setForm(f => ({ ...f, hospitalisation: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="oui">Oui</SelectItem><SelectItem value="non">Non</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
              {hasArret && (
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Jours d'arrêt prévisionnels</Label><Input type="number" min={0} value={form.joursArretPrevisionnels} onChange={e => setForm(f => ({ ...f, joursArretPrevisionnels: parseInt(e.target.value) || 0 }))} /></div>
                  <div><Label>Jours d'arrêt réels</Label><Input type="number" min={0} value={form.joursArretReels} onChange={e => setForm(f => ({ ...f, joursArretReels: parseInt(e.target.value) || 0 }))} /></div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>EPI portés</Label>
                  <Select value={form.epiPortes} onValueChange={v => setForm(f => ({ ...f, epiPortes: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="oui">Oui</SelectItem><SelectItem value="non">Non</SelectItem><SelectItem value="partiellement">Partiellement</SelectItem></SelectContent>
                  </Select>
                </div>
                <div><Label>EPI manquants</Label><Input value={form.epiManquants} onChange={e => setForm(f => ({ ...f, epiManquants: e.target.value }))} /></div>
              </div>
              <div><Label>Soins apportés</Label><Textarea value={form.soins} onChange={e => setForm(f => ({ ...f, soins: e.target.value }))} rows={4} className="min-h-[120px]" /></div>
            </CardContent>
          </Card>

          {/* Footer buttons */}
          <div className="flex justify-end gap-3 pb-10">
            <Button
              type="button"
              variant="outline"
              disabled={!form.employeId || !form.dateAccident}
              onClick={() => {
                const preview: any = {
                  numero_accident: generateNumero(),
                  employe_id: form.employeId,
                  date_accident: form.dateAccident,
                  heure_accident: form.heureAccident || null,
                  lieu: form.lieu || null,
                  ligne_id: !isSoufflage ? (form.ligneId || null) : null,
                  equipement_id: isSoufflage ? (form.machineId || null) : null,
                  activite_moment: form.activiteMoment || null,
                  description: form.description,
                  equipement_implique: form.equipementImplique || null,
                  nature_blessure: form.natureBlessure || null,
                  partie_corps: form.partieCorps || null,
                  soins: form.soins || null,
                  gravite: form.gravite,
                  jours_arret: form.joursArretPrevisionnels,
                  jours_arret_previsionnels: form.joursArretPrevisionnels,
                  jours_arret_reels: form.joursArretReels,
                  hospitalisation: form.hospitalisation,
                  epi_portes: form.epiPortes,
                  epi_manquants: form.epiManquants || null,
                  unite: u,
                  created_at: new Date().toISOString(),
                  statut_enquete: 'a_faire',
                  statut_actions: 'a_faire',
                  causes_profondes: [],
                };
                exportDeclarationATPDF(preview, employees, (isSoufflage ? machines : lignes) as any, posts);
              }}
            >
              <FileText className="h-4 w-4 mr-2" /> Exporter PDF Déclaration
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!canSave || saveMutation.isPending}
              style={{ backgroundColor: canSave ? '#1B2B4B' : undefined }}
              className="text-white"
            >
              {saveMutation.isPending ? 'Enregistrement...' : 'Enregistrer la déclaration'}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
