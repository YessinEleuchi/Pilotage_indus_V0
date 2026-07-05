import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useHRStore } from '@/store/hrStore';
import { Layout } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from '@/components/ui/command';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, GraduationCap, Trash2, ChevronDown, X } from 'lucide-react';
import { toast } from 'sonner';

interface FormationRow {
  id: string;
  type: string;
  categorie: string | null;
  operateur_id: string;
  machine_id: string | null;
  formateur: string | null;
  organisme: string | null;
  participants: string[] | null;
  date_formation: string;
  date_fin_formation: string | null;
  cout: number | null;
}

const CATEGORIES = ['Technique', 'Qualité', 'Sécurité', 'Hygiène', 'Management', 'Autre'];

function fmt(d: Date) { return d.toISOString().split('T')[0]; }
function fmtFR(s?: string | null) {
  if (!s) return '—';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}
function computeStatus(debut: string, fin?: string | null): 'Planifiée' | 'En cours' | 'Clôturée' {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(debut); d.setHours(0, 0, 0, 0);
  const f = new Date(fin || debut); f.setHours(0, 0, 0, 0);
  if (today < d) return 'Planifiée';
  if (today > f) return 'Clôturée';
  return 'En cours';
}

export default function FormationsSoufflage() {
  const { unite: authUnite } = useAuth();
  const unite = authUnite || 'soufflage';
  const { employees, posts, processes } = useHRStore();

  const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const operateurPostIds = useMemo(() => {
    return new Set(posts.filter(p => {
      const n = norm(p.name);
      return n.includes('operateur') || n.includes('ouvrier');
    }).map(p => p.id));
  }, [posts]);

  const operateurs = useMemo(
    () => employees
      .filter(e => operateurPostIds.has(e.postId))
      .slice()
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)),
    [employees, operateurPostIds]
  );

  // Formateurs internes = employés des processus Production OU Maintenance
  const formateurProcessIds = useMemo(() => {
    return new Set(processes.filter(p => {
      const n = norm(p.name);
      return n.includes('production') || n.includes('maintenance');
    }).map(p => p.id));
  }, [processes]);

  const formateursInternes = useMemo(
    () => employees
      .filter(e => formateurProcessIds.has(e.processId))
      .slice()
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)),
    [employees, formateurProcessIds]
  );

  const opNom = (id: string) => {
    const e = employees.find(x => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : '—';
  };

  const [rows, setRows] = useState<FormationRow[]>([]);
  const [loading, setLoading] = useState(false);

  const today = fmt(new Date());
  const emptyForm = {
    type: 'Interne' as 'Interne' | 'Externe',
    categorie: 'Technique',
    operateur_id: '',
    formateur: '',
    organisme: '',
    participants: [] as string[],
    date_formation: today,
    date_fin_formation: today,
    cout: '' as string | number,
  };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const fRes = await (supabase as any).from('formations_soufflage').select('*').eq('unite', unite).order('date_formation', { ascending: false });
    setRows((fRes.data || []) as FormationRow[]);
    setLoading(false);
  }, [unite]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const toggleParticipant = (id: string) => {
    setForm(f => ({
      ...f,
      participants: f.participants.includes(id)
        ? f.participants.filter(x => x !== id)
        : [...f.participants, id],
    }));
  };

  const save = async () => {
    if (!form.formateur.trim()) return toast.error('Indiquez le formateur');
    if (!form.categorie) return toast.error('Sélectionnez une catégorie');
    if (!form.date_formation || !form.date_fin_formation) return toast.error('Indiquez les dates');
    if (new Date(form.date_fin_formation) < new Date(form.date_formation))
      return toast.error('Date fin ≥ date début');

    if (form.participants.length === 0) return toast.error(form.type === 'Interne' ? 'Sélectionnez au moins un opérateur formé' : 'Sélectionnez au moins un participant');
    if (form.type === 'Externe' && !form.organisme.trim()) return toast.error('Indiquez l\'organisme');

    const payload: any = {
      type: form.type,
      categorie: form.categorie,
      operateur_id: form.participants[0],
      formateur: form.formateur.trim(),
      organisme: form.type === 'Externe' ? form.organisme.trim() : null,
      participants: form.participants,
      date_formation: form.date_formation,
      date_fin_formation: form.date_fin_formation,
      cout: Number(form.cout) || 0,
      duree_heures: 1,
      unite,
    };

    const { error } = await (supabase as any).from('formations_soufflage').insert(payload);
    if (error) return toast.error(error.message);
    toast.success('Formation enregistrée');
    setOpen(false);
    setForm(emptyForm);
    fetchAll();
  };

  const [toDelete, setToDelete] = useState<string | null>(null);
  const confirmRemove = async () => {
    if (!toDelete) return;
    const { error } = await (supabase as any).from('formations_soufflage').delete().eq('id', toDelete);
    setToDelete(null);
    if (error) return toast.error(error.message);
    toast.success('Supprimée');
    fetchAll();
  };

  return (
    <Layout
      title="Formations — Soufflage"
      subtitle="Gestion des formations internes et externes des opérateurs production."
      action={
        <Button onClick={() => { setForm(emptyForm); setOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" /> Ajouter une formation
        </Button>
      }
    >
      <div className="max-w-6xl mx-auto space-y-6">
        <Card className="rounded-md shadow-none border-border">
          <CardHeader className="border-b border-border py-3">
            <CardTitle className="text-sm font-semibold uppercase tracking-wide text-foreground flex items-center gap-2">
              <GraduationCap className="h-4 w-4" /> Liste des formations
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {loading ? (
              <div className="text-sm text-muted-foreground">Chargement…</div>
            ) : rows.length === 0 ? (
              <div className="text-sm text-muted-foreground">Aucune formation enregistrée.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Opérateurs formés</TableHead>
                    <TableHead>Catégorie</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Formateur</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead className="text-right">Coût (DT)</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(r => {
                    const isExt = r.type === 'Externe';
                    const list = (r.participants && r.participants.length > 0)
                      ? r.participants
                      : [r.operateur_id];
                    const status = computeStatus(r.date_formation, r.date_fin_formation);
                    const statusVariant = status === 'Clôturée' ? 'secondary' : status === 'En cours' ? 'default' : 'outline';
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="align-top max-w-[260px]">
                          {list.length > 1 ? (
                            <div>
                              <div className="font-medium">{list.length} opérateurs</div>
                              <div className="text-xs text-muted-foreground">
                                {list.map(opNom).join(', ')}
                              </div>
                            </div>
                          ) : (
                            <div className="font-medium">{opNom(list[0])}</div>
                          )}
                        </TableCell>
                        <TableCell>{r.categorie || '—'}</TableCell>
                        <TableCell>
                          <Badge className={isExt
                            ? 'bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-100'
                            : 'bg-sky-100 text-sky-800 border border-sky-200 hover:bg-sky-100'}>
                            {r.type}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={
                            status === 'Clôturée'
                              ? 'bg-slate-200 text-slate-700 border border-slate-300 hover:bg-slate-200'
                              : status === 'En cours'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-blue-100 text-blue-800 border border-blue-200 hover:bg-blue-100'
                          }>
                            {status}
                          </Badge>
                        </TableCell>
                        <TableCell>{r.formateur || '—'}</TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {fmtFR(r.date_formation)} → {fmtFR(r.date_fin_formation)}
                        </TableCell>
                        <TableCell className="text-right">{Number(r.cout || 0).toFixed(2)}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={() => setToDelete(r.id)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ajouter une formation — Soufflage</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>Type de formation *</Label>
              <RadioGroup
                value={form.type}
                onValueChange={(v) => setForm(f => ({
                  ...f,
                  type: v as 'Interne' | 'Externe',
                  organisme: v === 'Interne' ? '' : f.organisme,
                }))}
                className="flex gap-6 mt-2"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="Interne" id="t-int" />
                  <Label htmlFor="t-int" className="cursor-pointer">Interne</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="Externe" id="t-ext" />
                  <Label htmlFor="t-ext" className="cursor-pointer">Externe</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Catégorie de formation *</Label>
                <Select value={form.categorie} onValueChange={v => setForm(f => ({ ...f, categorie: v }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {form.type === 'Externe' && (
                <div>
                  <Label>Organisme de formation *</Label>
                  <Input
                    value={form.organisme}
                    onChange={e => setForm(f => ({ ...f, organisme: e.target.value }))}
                    placeholder="Ex : IFM, CETTEX"
                  />
                </div>
              )}
            </div>

            <div>
              <Label>
                {form.type === 'Interne' ? 'Opérateurs formés *' : 'Participants *'}
              </Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-between mt-1 font-normal">
                    {form.participants.length === 0 ? (
                      'Cliquer pour sélectionner…'
                    ) : (
                      <span>{form.participants.length} opérateur{form.participants.length > 1 ? 's' : ''} sélectionné{form.participants.length > 1 ? 's' : ''}</span>
                    )}
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Rechercher un opérateur…" />
                    <CommandEmpty>Aucun opérateur trouvé.</CommandEmpty>
                    <CommandGroup className="max-h-60 overflow-y-auto">
                      {operateurs.length === 0 ? (
                        <CommandItem disabled>Aucun opérateur production trouvé.</CommandItem>
                      ) : operateurs.map(e => {
                        const selected = form.participants.includes(e.id);
                        return (
                          <CommandItem
                            key={e.id}
                            onSelect={() => toggleParticipant(e.id)}
                            className="flex items-center gap-2 cursor-pointer"
                          >
                            <Checkbox checked={selected} />
                            <span className="flex-1">{e.firstName} {e.lastName}</span>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </Command>
                </PopoverContent>
              </Popover>
              {form.participants.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {form.participants.map(id => (
                    <Badge key={id} variant="secondary" className="flex items-center gap-1 pr-1">
                      {opNom(id)}
                      <button
                        type="button"
                        onClick={() => toggleParticipant(id)}
                        className="rounded-full hover:bg-muted p-0.5"
                        aria-label="Retirer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div>
              <Label>Formateur *</Label>
              {form.type === 'Interne' ? (
                <Select value={form.formateur} onValueChange={v => setForm(f => ({ ...f, formateur: v }))}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un formateur (Production / Maintenance)" /></SelectTrigger>
                  <SelectContent>
                    {formateursInternes.length === 0 ? (
                      <div className="px-3 py-2 text-sm text-muted-foreground">Aucun employé Production/Maintenance trouvé.</div>
                    ) : formateursInternes.map(e => (
                      <SelectItem key={e.id} value={`${e.firstName} ${e.lastName}`}>
                        {e.firstName} {e.lastName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={form.formateur}
                  onChange={e => setForm(f => ({ ...f, formateur: e.target.value }))}
                  placeholder="Ex : M. Salah"
                />
              )}
            </div>



            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Date début *</Label>
                <Input type="date" value={form.date_formation}
                  onChange={e => setForm(f => ({ ...f, date_formation: e.target.value }))} />
              </div>
              <div>
                <Label>Date fin *</Label>
                <Input type="date" value={form.date_fin_formation}
                  onChange={e => setForm(f => ({ ...f, date_fin_formation: e.target.value }))} />
              </div>
              <div>
                <Label>Coût (DT)</Label>
                <Input type="number" min={0} value={form.cout}
                  onChange={e => setForm(f => ({ ...f, cout: e.target.value }))} />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            <Button onClick={save}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette formation ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est définitive et ne peut pas être annulée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
