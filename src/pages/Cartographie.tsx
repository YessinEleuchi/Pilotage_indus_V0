import { useState } from 'react';
import { Layout } from '@/components/Layout';
import { useHRStore } from '@/store/hrStore';
import { Badge } from '@/components/hr/UIComponents';
import { Plus, Users, Building2, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import type { HierarchicalLevel } from '@/types/hr';

const PRESET_COLORS = ['#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];

export default function Cartographie() {
  const { processes, posts, employees, competencies, addProcess, updateProcess, deleteProcess, addPost, updatePost, deletePost } = useHRStore();

  const [processModal, setProcessModal] = useState(false);
  const [editProcessId, setEditProcessId] = useState<string | null>(null);
  const [postModal, setPostModal] = useState<string | null>(null);
  const [editPostId, setEditPostId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ type: 'process' | 'post'; id: string; name: string } | null>(null);

  const [newProcess, setNewProcess] = useState({ name: '', description: '', color: PRESET_COLORS[0] });
  const [newPost, setNewPost] = useState({ name: '', level: 'Opérateur' as HierarchicalLevel, description: '' });

  const openEditProcess = (id: string) => {
    const p = processes.find(x => x.id === id);
    if (!p) return;
    setNewProcess({ name: p.name, description: p.description, color: p.color });
    setEditProcessId(id);
    setProcessModal(true);
  };

  const openEditPost = (id: string, processId: string) => {
    const p = posts.find(x => x.id === id);
    if (!p) return;
    setNewPost({ name: p.name, level: p.level, description: p.description });
    setEditPostId(id);
    setPostModal(processId);
  };

  const handleSaveProcess = () => {
    if (!newProcess.name.trim()) return;
    if (editProcessId) {
      updateProcess(editProcessId, newProcess);
      toast({ title: 'Processus modifié', description: newProcess.name });
    } else {
      addProcess(newProcess);
      toast({ title: 'Processus ajouté', description: newProcess.name });
    }
    setNewProcess({ name: '', description: '', color: PRESET_COLORS[0] });
    setEditProcessId(null);
    setProcessModal(false);
  };

  const handleSavePost = () => {
    if (!newPost.name.trim() || !postModal) return;
    if (editPostId) {
      updatePost(editPostId, newPost);
      toast({ title: 'Poste modifié', description: newPost.name });
    } else {
      addPost({ ...newPost, processId: postModal });
      toast({ title: 'Poste ajouté', description: newPost.name });
    }
    setNewPost({ name: '', level: 'Opérateur', description: '' });
    setEditPostId(null);
    setPostModal(null);
  };

  const handleDelete = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.type === 'process') {
      deleteProcess(deleteConfirm.id);
      toast({ title: 'Processus supprimé', description: deleteConfirm.name });
    } else {
      deletePost(deleteConfirm.id);
      toast({ title: 'Poste supprimé', description: deleteConfirm.name });
    }
    setDeleteConfirm(null);
  };

  return (
    <Layout
      title="Cartographie des processus"
      subtitle="Organisation des processus et postes"
      action={
        <Button onClick={() => { setEditProcessId(null); setNewProcess({ name: '', description: '', color: PRESET_COLORS[0] }); setProcessModal(true); }} className="bg-primary hover:bg-primary/90">
          <Plus className="h-4 w-4 mr-2" />Nouveau processus
        </Button>
      }
    >
      <div className="grid lg:grid-cols-3 gap-5">
        {processes.map(process => {
          const processPosts = posts.filter(p => p.processId === process.id);
          const processEmps = employees.filter(e => e.processId === process.id);

          return (
            <div key={process.id} className="card-surface overflow-hidden border-t-2" style={{ borderTopColor: process.color }}>
              <div className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: process.color }} />
                  <h3 className="text-sm font-semibold flex-1 truncate">{process.name}</h3>
                  <button onClick={() => openEditProcess(process.id)} className="text-muted-foreground hover:text-foreground p-1"><Pencil className="h-3.5 w-3.5" /></button>
                  <button onClick={() => setDeleteConfirm({ type: 'process', id: process.id, name: process.name })} className="text-muted-foreground hover:text-destructive p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                {process.description && <p className="text-[10px] text-muted-foreground mb-2 truncate">{process.description}</p>}
                <div className="flex items-center gap-3 text-[10px] text-muted-foreground mb-3">
                  <span>{processPosts.length} postes</span>
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" />{processEmps.length} employés</span>
                </div>

                {/* Posts list */}
                <div className="space-y-1.5 mb-3">
                  {processPosts.map(post => {
                    const postEmps = employees.filter(e => e.postId === post.id);
                    const postComps = competencies.filter(c => c.postId === post.id);
                    return (
                      <div key={post.id} className="bg-muted/30 border border-border rounded-lg p-2.5 hover:border-primary/30 transition-all group">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <p className="text-xs font-medium truncate flex-1">{post.name}</p>
                          <button onClick={() => openEditPost(post.id, process.id)} className="text-muted-foreground hover:text-foreground p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"><Pencil className="h-3 w-3" /></button>
                          <button onClick={() => setDeleteConfirm({ type: 'post', id: post.id, name: post.name })} className="text-muted-foreground hover:text-destructive p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 className="h-3 w-3" /></button>
                        </div>
                        <div className="flex items-center gap-2 mt-1 ml-5">
                          <span className="text-[10px] text-muted-foreground"><Users className="h-3 w-3 inline mr-0.5" />{postEmps.length}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={() => { setEditPostId(null); setNewPost({ name: '', level: 'Opérateur', description: '' }); setPostModal(process.id); }}
                  className="text-[11px] text-muted-foreground hover:text-primary transition-colors flex items-center gap-1"
                >
                  <Plus className="h-3 w-3" /> Ajouter un poste
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {processes.length === 0 && (
        <div className="card-surface p-12 text-center text-muted-foreground text-sm">
          Aucun processus défini. Cliquez sur "Nouveau processus" pour commencer.
        </div>
      )}

      {/* Process Modal */}
      <Dialog open={processModal} onOpenChange={setProcessModal}>
        <DialogContent className="bg-card border-border">
          <DialogHeader>
            <DialogTitle>{editProcessId ? 'Modifier le processus' : 'Nouveau processus'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input placeholder="Nom du processus" value={newProcess.name} onChange={e => setNewProcess(p => ({ ...p, name: e.target.value }))} className="bg-muted/30 border-border" />
            <Textarea placeholder="Description" value={newProcess.description} onChange={e => setNewProcess(p => ({ ...p, description: e.target.value }))} className="bg-muted/30 border-border" />
            <div>
              <p className="label-text mb-2">Couleur</p>
              <div className="flex gap-2">
                {PRESET_COLORS.map(c => (
                  <button key={c} onClick={() => setNewProcess(p => ({ ...p, color: c }))} className={`w-8 h-8 rounded-full transition-transform ${newProcess.color === c ? 'scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <Button onClick={handleSaveProcess} className="w-full bg-primary hover:bg-primary/90">{editProcessId ? 'Enregistrer' : 'Créer'}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Post Modal */}
      <Dialog open={!!postModal} onOpenChange={() => { setPostModal(null); setEditPostId(null); }}>
        <DialogContent className="bg-card border-border">
          <DialogHeader><DialogTitle>{editPostId ? 'Modifier le poste' : `Nouveau poste — ${processes.find(p => p.id === postModal)?.name}`}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Input placeholder="Nom du poste" value={newPost.name} onChange={e => setNewPost(p => ({ ...p, name: e.target.value }))} className="bg-muted/30 border-border" />
            <Textarea placeholder="Description" value={newPost.description} onChange={e => setNewPost(p => ({ ...p, description: e.target.value }))} className="bg-muted/30 border-border" />
            <Button onClick={handleSavePost} className="w-full bg-primary hover:bg-primary/90">{editPostId ? 'Enregistrer' : 'Créer'}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
            <AlertDialogDescription>
              Supprimer {deleteConfirm?.type === 'process' ? 'le processus' : 'le poste'} "{deleteConfirm?.name}" ?
              {deleteConfirm?.type === 'process' && ' Tous les postes et employés associés seront également supprimés.'}
              {deleteConfirm?.type === 'post' && ' Les employés et compétences associés seront également supprimés.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
