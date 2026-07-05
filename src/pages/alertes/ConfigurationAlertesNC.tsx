import { useEffect, useState } from 'react';
import { Layout } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useUnite } from '@/contexts/UniteContext';
import { useToast } from '@/hooks/use-toast';
import { AlerteConfig, getConfig, saveConfig, verifierAlertes } from '@/utils/alertesNC';
import { Save, Mail, AlertTriangle, RefreshCw } from 'lucide-react';

export default function ConfigurationAlertesNC() {
  const { unite } = useUnite();
  const { toast } = useToast();
  const [cfg, setCfg] = useState<AlerteConfig | null>(null);
  const [emailsText, setEmailsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    getConfig(unite).then(c => {
      setCfg(c);
      setEmailsText((c?.destinataires_emails || []).join('\n'));
    });
  }, [unite]);

  const handleSave = async () => {
    if (!cfg) return;
    setSaving(true);
    const emails = emailsText.split('\n').map(s => s.trim()).filter(Boolean);
    const { error } = await saveConfig({ ...cfg, destinataires_emails: emails, module: unite });
    setSaving(false);
    if (error) toast({ title: 'Erreur', description: error.message, variant: 'destructive' });
    else toast({ title: 'Configuration enregistrée' });
  };

  const handleVerifier = async () => {
    setVerifying(true);
    const n = await verifierAlertes(unite);
    setVerifying(false);
    toast({ title: 'Vérification terminée', description: `${n} nouvelle(s) alerte(s) générée(s)` });
  };

  const handleTestEmail = () => {
    toast({
      title: 'Envoi email simulé',
      description: 'L\'envoi réel d\'emails nécessite la configuration d\'un domaine email Lovable. Pour l\'instant, les destinataires sont enregistrés mais aucun email n\'est envoyé.',
    });
  };

  if (!cfg) return <Layout title="Configuration alertes NC"><p>Chargement...</p></Layout>;

  return (
    <Layout title="Configuration alertes NC" subtitle={`Module : ${unite === 'soufflage' ? 'Soufflage' : 'Détergents'}`}>
      <div className="max-w-3xl space-y-6">

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-600" />
              Seuils NC (cause Main d'œuvre)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Seuil hebdomadaire (7 jours)</Label>
                <Input type="number" min={1} value={cfg.seuil_hebdomadaire}
                  onChange={(e) => setCfg({ ...cfg, seuil_hebdomadaire: parseInt(e.target.value) || 1 })} />
                <p className="text-xs text-muted-foreground mt-1">quantités NC</p>
              </div>
              <div>
                <Label>Seuil mensuel (30 jours)</Label>
                <Input type="number" min={1} value={cfg.seuil_mensuel}
                  onChange={(e) => setCfg({ ...cfg, seuil_mensuel: parseInt(e.target.value) || 1 })} />
                <p className="text-xs text-muted-foreground mt-1">quantités NC</p>
              </div>
              <div>
                <Label>Récurrence (même poste)</Label>
                <Input type="number" min={1} value={cfg.seuil_recurrence}
                  onChange={(e) => setCfg({ ...cfg, seuil_recurrence: parseInt(e.target.value) || 1 })} />
                <p className="text-xs text-muted-foreground mt-1">fois en 7 jours</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-blue-600" />
              Notifications email
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <Label htmlFor="email-toggle">Activer les alertes email</Label>
              <Switch id="email-toggle" checked={cfg.alertes_email}
                onCheckedChange={(v) => setCfg({ ...cfg, alertes_email: v })} />
            </div>
            <div>
              <Label>Destinataires (un email par ligne)</Label>
              <Textarea
                value={emailsText}
                onChange={(e) => setEmailsText(e.target.value)}
                placeholder={'responsable@jmal-industries.com\nqualite@jmal-industries.com'}
                rows={6}
                className="font-mono text-sm mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">
                {emailsText.split('\n').filter(s => s.trim()).length} destinataire(s) configuré(s)
              </p>
            </div>
            <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              ⚠️ L'envoi réel d'emails nécessite la configuration préalable d'un domaine email JMAL.
              Les destinataires sont déjà enregistrés et seront utilisés dès que le domaine sera configuré.
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-2 flex-wrap">
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </Button>
          <Button variant="outline" onClick={handleTestEmail}>
            <Mail className="h-4 w-4 mr-2" />
            Tester l'envoi email
          </Button>
          <Button variant="outline" onClick={handleVerifier} disabled={verifying}>
            <RefreshCw className={`h-4 w-4 mr-2 ${verifying ? 'animate-spin' : ''}`} />
            Vérifier les seuils maintenant
          </Button>
        </div>

      </div>
    </Layout>
  );
}
