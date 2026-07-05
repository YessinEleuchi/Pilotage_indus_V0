import { useState, useMemo } from 'react';
import { Layout } from '@/components/Layout';
import { useHRStore } from '@/store/hrStore';
import { Avatar, Badge } from '@/components/hr/UIComponents';
import { Plus, Search, MoreHorizontal, Pencil, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from '@/hooks/use-toast';
import type { Employee } from '@/types/hr';

export default function Employes() {
  const { employees, processes, posts, addEmployee, updateEmployee, deleteEmployee } = useHRStore();
  const [search, setSearch] = useState('');
  const [processFilter, setProcessFilter] = useState('all');
  const [postFilter, setPostFilter] = useState('all');
  const [modal, setModal] = useState<{ open: boolean; editing?: Employee }>({ open: false });
  const [form, setForm] = useState({ firstName: '', lastName: '', matricule: '', email: '', phone: '', hireDate: '', postId: '', processId: '' });

  const filtered = useMemo(() => {
    return employees.filter(e => {
      const name = `${e.firstName} ${e.lastName} ${e.email} ${e.matricule}`.toLowerCase();
      if (search && !name.includes(search.toLowerCase())) return false;
      if (processFilter !== 'all' && e.processId !== processFilter) return false;
      if (postFilter !== 'all' && e.postId !== postFilter) return false;
      return true;
    });
  }, [employees, search, processFilter, postFilter]);


  const openAdd = () => {
    setForm({ firstName: '', lastName: '', matricule: `MAT-${String(employees.length + 1).padStart(3, '0')}`, email: '', phone: '', hireDate: new Date().toISOString().split('T')[0], postId: '', processId: '' });
    setModal({ open: true });
  };

  const openEdit = (emp: Employee) => {
    setForm({ firstName: emp.firstName, lastName: emp.lastName, matricule: emp.matricule, email: emp.email, phone: emp.phone, hireDate: emp.hireDate, postId: emp.postId, processId: emp.processId });
    setModal({ open: true, editing: emp });
  };

  const handleSave = () => {
    if (!form.firstName || !form.lastName || !form.postId) return;
    if (modal.editing) {
      updateEmployee(modal.editing.id, form);
      toast({ title: 'Employé modifié' });
    } else {
      addEmployee(form);
      toast({ title: 'Employé ajouté' });
    }
    setModal({ open: false });
  };

  const handleDelete = (id: string) => {
    deleteEmployee(id);
    toast({ title: 'Employé supprimé', variant: 'destructive' });
  };

  const filteredPosts = form.processId ? posts.filter(p => p.processId === form.processId) : posts;

  return (
    <Layout
      title="Annuaire employés"
      subtitle={`${employees.length} employés enregistrés`}
      action={<Button onClick={openAdd} className="bg-primary hover:bg-primary/90"><Plus className="h-4 w-4 mr-2" />Nouvel employé</Button>}
    >
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 bg-surface-elevated border-border" />
        </div>
        <Select value={processFilter} onValueChange={v => { setProcessFilter(v); setPostFilter('all'); }}>
          <SelectTrigger className="w-[180px] bg-surface-elevated border-border"><SelectValue placeholder="Processus" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les processus</SelectItem>
            {processes.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={postFilter} onValueChange={setPostFilter}>
          <SelectTrigger className="w-[180px] bg-surface-elevated border-border"><SelectValue placeholder="Poste" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les postes</SelectItem>
            {(processFilter !== 'all' ? posts.filter(p => p.processId === processFilter) : posts).map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="card-surface overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border">
              <th className="label-text text-left px-4 py-3">Employé</th>
              <th className="label-text text-left px-4 py-3">Matricule</th>
              <th className="label-text text-left px-4 py-3">Processus</th>
              <th className="label-text text-left px-4 py-3">Poste</th>
              <th className="label-text text-left px-4 py-3">Date d'entrée</th>
              <th className="label-text text-left px-4 py-3 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(emp => {
              const process = processes.find(p => p.id === emp.processId);
              const post = posts.find(p => p.id === emp.postId);
              return (
                <tr key={emp.id} className="border-b border-border/50 hover:bg-muted/5 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar firstName={emp.firstName} lastName={emp.lastName} />
                      <div>
                        <p className="text-sm font-medium">{emp.firstName} {emp.lastName}</p>
                        <p className="text-[11px] text-muted-foreground">{emp.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{emp.matricule}</td>
                  <td className="px-4 py-3">
                    {process && (
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: process.color }} />
                        {process.name}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">{post?.name}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(emp.hireDate).toLocaleDateString('fr-FR')}</td>
                  <td className="px-4 py-3">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openEdit(emp)}><Pencil className="h-3.5 w-3.5 mr-2" />Modifier</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDelete(emp.id)} className="text-destructive"><Trash2 className="h-3.5 w-3.5 mr-2" />Supprimer</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="flex flex-col items-center py-12">
            <Users className="h-8 w-8 text-muted-foreground mb-2" />
            <p className="text-sm text-muted-foreground">Aucun employé trouvé</p>
          </div>
        )}
      </div>

      {/* Employee Modal */}
      <Dialog open={modal.open} onOpenChange={(o) => setModal({ open: o })}>
        <DialogContent className="bg-card border-border">
          <DialogHeader><DialogTitle>{modal.editing ? 'Modifier' : 'Nouvel'} employé</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <Input placeholder="Prénom" value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} className="bg-surface-elevated border-border" />
            <Input placeholder="Nom" value={form.lastName} onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} className="bg-surface-elevated border-border" />
            <Input placeholder="Matricule" value={form.matricule} onChange={e => setForm(f => ({ ...f, matricule: e.target.value }))} className="bg-surface-elevated border-border font-mono" />
            <Input placeholder="Email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className="bg-surface-elevated border-border" />
            <Input type="date" value={form.hireDate} onChange={e => setForm(f => ({ ...f, hireDate: e.target.value }))} className="bg-surface-elevated border-border" />
            <Input placeholder="Téléphone" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} className="bg-surface-elevated border-border" />
            <Select value={form.processId} onValueChange={v => setForm(f => ({ ...f, processId: v, postId: '' }))}>
              <SelectTrigger className="bg-surface-elevated border-border"><SelectValue placeholder="Processus" /></SelectTrigger>
              <SelectContent>{processes.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={form.postId} onValueChange={v => setForm(f => ({ ...f, postId: v }))}>
              <SelectTrigger className="bg-surface-elevated border-border"><SelectValue placeholder="Poste" /></SelectTrigger>
              <SelectContent>{filteredPosts.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button onClick={handleSave} className="w-full mt-2 bg-primary hover:bg-primary/90">
            {modal.editing ? 'Enregistrer' : 'Créer'}
          </Button>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
