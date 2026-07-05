import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useHRStore } from '@/store/hrStore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList } from 'recharts';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { formatFullNumber, formatFullPercent } from '@/utils/numberFormat';

interface Props {
  unite: 'detergents' | 'soufflage';
}

interface NCRow {
  id: string;
  date: string;
  quantite_nc: number;
  operateur_responsable_id: string | null;
}

const MOIS_NOMS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

export function CourbeTendanceOperateur({ unite }: Props) {
  const { employees } = useHRStore();
  const [ncs, setNcs] = useState<NCRow[]>([]);
  const [operateurId, setOperateurId] = useState<string>('');
  const [periode, setPeriode] = useState<'30' | '90' | '180'>('90');
  const [typeDonnee, setTypeDonnee] = useState<'quantite' | 'declarations'>('quantite');

  useEffect(() => {
    (async () => {
      const dateMin = new Date();
      dateMin.setDate(dateMin.getDate() - 365);
      const { data } = await supabase
        .from('nc')
        .select('id, date, quantite_nc, operateur_responsable_id')
        .eq('unite', unite)
        .eq('cause_5m', "Main d'œuvre")
        .not('operateur_responsable_id', 'is', null)
        .gte('date', dateMin.toISOString().split('T')[0]);
      setNcs((data || []) as NCRow[]);
    })();
  }, [unite]);

  const empName = (id: string) => {
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : 'Inconnu';
  };

  const operateurOptions = useMemo(() => {
    const ids = new Set(ncs.map(n => n.operateur_responsable_id).filter(Boolean) as string[]);
    return [...ids].map(id => ({ id, nom: empName(id) })).sort((a, b) => a.nom.localeCompare(b.nom));
  }, [ncs, employees]);

  useEffect(() => {
    if (!operateurId && operateurOptions.length > 0) setOperateurId(operateurOptions[0].id);
  }, [operateurOptions, operateurId]);

  const { data, tendance, evolution, moyenne, meilleur, pire, periodeLabel } = useMemo(() => {
    if (!operateurId) return { data: [], tendance: 'stable', evolution: 0, moyenne: 0, meilleur: null as any, pire: null as any, periodeLabel: '' };
    const jours = parseInt(periode);
    const dateMin = new Date();
    dateMin.setDate(dateMin.getDate() - jours);
    const minStr = dateMin.toISOString().split('T')[0];
    const lignes = ncs.filter(n => n.operateur_responsable_id === operateurId && n.date >= minStr);

    // Agréger par mois (YYYY-MM)
    const parMois: Record<string, number> = {};
    lignes.forEach(n => {
      const m = n.date.slice(0, 7);
      const v = typeDonnee === 'quantite' ? n.quantite_nc : 1;
      parMois[m] = (parMois[m] || 0) + v;
    });

    // Construire la série continue mois par mois sur la période
    const mois: { key: string; label: string }[] = [];
    const cur = new Date();
    cur.setDate(1);
    const startMonth = new Date(dateMin); startMonth.setDate(1);
    const iter = new Date(startMonth);
    while (iter <= cur) {
      const k = `${iter.getFullYear()}-${String(iter.getMonth() + 1).padStart(2, '0')}`;
      mois.push({ key: k, label: MOIS_NOMS[iter.getMonth()] });
      iter.setMonth(iter.getMonth() + 1);
    }

    const serie = mois.map(m => ({ name: m.label, key: m.key, value: parMois[m.key] || 0 }));

    const total = serie.reduce((s, x) => s + x.value, 0);
    const moy = serie.length > 0 ? total / serie.length : 0;
    const sorted = [...serie].filter(s => s.value > 0).sort((a, b) => b.value - a.value);
    const pire = sorted[0] || null;
    const meilleur = sorted[sorted.length - 1] || null;

    // Tendance : compare 2 derniers mois
    const last = serie[serie.length - 1]?.value || 0;
    const prev = serie[serie.length - 2]?.value || 0;
    let tend: 'hausse' | 'baisse' | 'stable' = 'stable';
    let evo = 0;
    if (prev > 0) {
      evo = ((last - prev) / prev) * 100;
      if (evo > 5) tend = 'hausse';
      else if (evo < -5) tend = 'baisse';
    } else if (last > 0) {
      tend = 'hausse';
      evo = 100;
    }

    const debut = dateMin.toLocaleDateString('fr-FR');
    const fin = new Date().toLocaleDateString('fr-FR');
    return { data: serie, tendance: tend, evolution: evo, moyenne: moy, meilleur, pire, periodeLabel: `${debut} → ${fin}` };
  }, [ncs, operateurId, periode, typeDonnee]);

  const tendanceUI = {
    hausse: { icon: <TrendingUp className="h-4 w-4" />, txt: `En hausse (+${formatFullPercent(evolution)})`, cls: 'text-red-600 bg-red-50 border-red-200', alerte: '→ Alerte formation' },
    baisse: { icon: <TrendingDown className="h-4 w-4" />, txt: `En baisse (${formatFullPercent(evolution)})`, cls: 'text-green-600 bg-green-50 border-green-200', alerte: '→ Bonne progression' },
    stable: { icon: <Minus className="h-4 w-4" />, txt: 'Stable', cls: 'text-blue-600 bg-blue-50 border-blue-200', alerte: '' },
  }[tendance];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Évolution individuelle des NC par opérateur</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Opérateur</label>
            <Select value={operateurId} onValueChange={setOperateurId}>
              <SelectTrigger className="w-56"><SelectValue placeholder="Sélectionner…" /></SelectTrigger>
              <SelectContent>{operateurOptions.map(o => <SelectItem key={o.id} value={o.id}>{o.nom}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Période</label>
            <Select value={periode} onValueChange={(v) => setPeriode(v as any)}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30 jours</SelectItem>
                <SelectItem value="90">90 jours</SelectItem>
                <SelectItem value="180">6 mois</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Type de donnée</label>
            <Select value={typeDonnee} onValueChange={(v) => setTypeDonnee(v as any)}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="quantite">Quantité NC</SelectItem>
                <SelectItem value="declarations">Déclarations NC</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {operateurId && (
          <>
            <div className="text-sm text-muted-foreground">
              <strong className="text-foreground">{empName(operateurId)}</strong> — Période : {periodeLabel}
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={data} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} label={{ value: typeDonnee === 'quantite' ? 'Quantité NC' : 'Déclarations', angle: -90, position: 'insideLeft', style: { fontSize: 11 } }} />
                <Tooltip />
                <Line type="monotone" dataKey="value" stroke="#ef4444" strokeWidth={2} dot={{ r: 5, fill: '#ef4444' }} activeDot={{ r: 7 }}>
                  <LabelList dataKey="value" position="top" style={{ fontSize: 11, fontWeight: 600 }} />
                </Line>
              </LineChart>
            </ResponsiveContainer>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm">
              <div className={`border rounded-lg p-3 ${tendanceUI.cls} flex items-center gap-2`}>
                {tendanceUI.icon}
                <div>
                  <div className="text-xs opacity-80">TENDANCE</div>
                  <div className="font-semibold">{tendanceUI.txt}</div>
                  {tendanceUI.alerte && <div className="text-xs">{tendanceUI.alerte}</div>}
                </div>
              </div>
              <div className="border rounded-lg p-3 bg-muted/30">
                <div className="text-xs text-muted-foreground">MOYENNE</div>
                <div className="font-semibold">{formatFullNumber(moyenne)} {typeDonnee === 'quantite' ? 'NC' : 'décl.'} / mois</div>
              </div>
              <div className="border rounded-lg p-3 bg-green-50 border-green-200">
                <div className="text-xs text-green-700">MEILLEUR MOIS</div>
                <div className="font-semibold text-green-700">{meilleur ? `${meilleur.name} : ${meilleur.value}` : '—'}</div>
              </div>
              <div className="border rounded-lg p-3 bg-red-50 border-red-200">
                <div className="text-xs text-red-700">PIRE MOIS</div>
                <div className="font-semibold text-red-700">{pire ? `${pire.name} : ${pire.value}` : '—'}</div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
