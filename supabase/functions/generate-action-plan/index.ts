import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { employeeName, postName, processName, ligneName, competenceName, scoreActuel, scoreMax, scoreCible, ecart, autresCompetences, nbNCMois, trsMoyenLigne, anciennete, formationsSuivies } = await req.json();

    const prompt = `Tu es un expert en développement des compétences industrielles et en gestion des ressources humaines dans le secteur de la fabrication de produits chimiques et détergents.

Un opérateur présente un écart de compétences. Tu dois générer un plan de développement très précis, concret et immédiatement applicable pour éliminer cet écart.

Contexte de l'opérateur :
- Nom : ${employeeName}
- Poste : ${postName}
- Processus : ${processName}
- Ligne de production : ${ligneName || 'Non affectée'}
- Compétence déficitaire : ${competenceName}
- Score actuel : ${scoreActuel} / ${scoreMax}
- Score cible requis : ${scoreCible}
- Écart : ${ecart} points
- Autres compétences de l'opérateur : ${autresCompetences || 'Non évaluées'}
- Nombre de NC à sa responsabilité ce mois : ${nbNCMois || 0}
- TRS moyen de sa ligne ce mois : ${trsMoyenLigne || 'N/A'}
- Ancienneté sur ce poste : ${anciennete || 'Non renseignée'}
- Formations déjà suivies : ${formationsSuivies || 'Aucune'}

Génère un plan de développement structuré en 5 parties. Sois extrêmement spécifique et pratique. Évite les généralités. Chaque action doit être précise, mesurable et directement applicable dans une usine de fabrication de détergents.

Réponds en JSON avec cette structure exacte :
{
  "diagnostic": {
    "titre": "DIAGNOSTIC PRÉCIS DE L'ÉCART",
    "analyse": "texte détaillé",
    "risques": ["risque 1", "risque 2"],
    "lienNC": "texte si applicable"
  },
  "actionsImmediates": {
    "titre": "ACTIONS IMMÉDIATES (Semaine 1)",
    "actions": [{"action": "texte", "responsable": "qui", "duree": "durée"}]
  },
  "planFormation": {
    "titre": "PLAN DE FORMATION CIBLÉ (Semaine 2 à 4)",
    "modules": [{"nom": "module", "contenu": "détail", "methode": "méthode", "duree": "durée"}]
  },
  "misePratique": {
    "titre": "MISE EN PRATIQUE SUPERVISÉE (Mois 2)",
    "scenarios": [{"scenario": "texte", "critere": "critère de validation"}],
    "pointsControle": ["point 1"]
  },
  "indicateurs": {
    "titre": "INDICATEURS DE RÉUSSITE",
    "metriques": [{"nom": "métrique", "cible": "valeur cible", "frequence": "fréquence mesure"}],
    "seuilMinimum": "seuil",
    "planConsolidation": "texte"
  },
  "formationRecommandee": {
    "titre": "titre formation recommandée",
    "type": "technique|qualité|sécurité|procédé",
    "dureeHeures": 8,
    "contenu": "programme recommandé",
    "objectifs": "objectifs de la formation"
  }
}

Réponds UNIQUEMENT avec le JSON, sans texte autour.`;

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) throw new Error("LOVABLE_API_KEY not set");

    console.log("Calling Lovable AI API...");

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "Tu es un expert RH industriel. Réponds toujours en JSON valide, sans texte autour." },
          { role: "user", content: prompt },
        ],
        max_tokens: 3000,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("AI API error:", response.status, err);
      throw new Error(`AI API error: ${response.status} - ${err}`);
    }

    const result = await response.json();
    let content = result.choices?.[0]?.message?.content || "";
    
    // Clean markdown code blocks if present
    content = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

    let plan;
    try {
      plan = JSON.parse(content);
    } catch {
      plan = { raw: content, parseError: true };
    }

    return new Response(JSON.stringify({ plan }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
