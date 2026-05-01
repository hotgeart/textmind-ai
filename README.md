# TextMind AI

Extension Chrome qui ajoute deux entrées **Corriger** et **Reformuler** au menu clic droit dans toutes les zones de saisie. Tout tourne **localement** via Gemini Nano (Chrome Built-in AI). **Aucune clé API, aucune donnée envoyée à un serveur, aucun token.**

## Pré-requis utilisateur final

- **Chrome 138+** sur Windows 10/11, macOS 13+, Linux, ou ChromeOS (Chromebook Plus)
- **~22 Go d'espace disque** libre (pour le modèle Gemini Nano)
- **GPU avec ≥ 4 Go VRAM**
- **Connexion Internet** au premier lancement (téléchargement unique du modèle)

L'extension utilise le **Prompt API**, qui est **stable** dans les extensions Chrome depuis Chrome 138 — donc **aucun origin trial, aucun flag, aucune manipulation** côté utilisateur.

## Installation locale (mode développeur)

1. Ouvrez `chrome://extensions`
2. Activez **Mode développeur** (en haut à droite)
3. Cliquez sur **Charger l'extension non empaquetée**
4. Sélectionnez le dossier `D:\laragon\www\textmind-ai`
5. Au premier clic sur **Corriger** ou **Reformuler**, Gemini Nano se télécharge en arrière-plan (visible dans la popup avec barre de progression). Le téléchargement peut prendre quelques minutes selon la connexion.

## Publication sur le Chrome Web Store

L'extension est prête à être publiée — il n'y a aucune dépendance à une feature expérimentale. Suivez la procédure standard :

1. Empaquetez l'extension : `chrome://extensions` → **Empaqueter l'extension** → un `.crx` et un `.pem` sont générés
2. Conservez le `.pem` précieusement (clé privée — sans elle, plus de mises à jour possibles)
3. Créez un compte développeur Chrome Web Store (frais unique de 5 $)
4. Uploadez le ZIP du dossier (pas le `.crx`) sur https://chrome.google.com/webstore/devconsole
5. Remplissez les métadonnées (icônes 128×128, captures d'écran, description)

## Utilisation

1. **Faites un clic droit** dans un `<textarea>`, `<input>` texte, ou un champ `contenteditable` (Gmail, Discord, X, formulaires…)
2. Dans le menu contextuel, choisissez :
   - **TextMind : Corriger** — corrige orthographe et grammaire en **conservant le ton** original
   - **TextMind : Reformuler (formel)** — reformule en passant à un **registre plus formel**
3. Un toast en bas-droite indique l'avancement, puis le texte est remplacé.

**Astuce** : si vous **sélectionnez d'abord du texte** avant le clic droit, seule la sélection est traitée. Sans sélection, c'est le contenu entier du champ qui est corrigé.

## Architecture

```
textmind-ai/
├── manifest.json             # MV3, contextMenus, aucun token requis
├── src/
│   ├── background.js         # Service worker — menu contextuel + Prompt API
│   ├── content.js            # Toast de feedback + remplacement texte
│   ├── content.css           # (placeholder, styles dans Shadow DOM)
│   └── popup/                # Statut du modèle
└── README.md
```

L'extension utilise un seul appel `LanguageModel.create()` par mode (Corriger / Reformuler), avec un *system prompt* dédié à chaque tâche. Les sessions sont mises en cache dans le service worker.

## Limites connues

- **Texte > 4000 caractères** : refusé (fenêtre de contexte de Gemini Nano)
- **Champs trop petits** (hauteur < 30 px) : ignorés volontairement
- **Iframes** : non supportés en V1 (`all_frames: false`)
- **Qualité de correction** : le Prompt API est un LLM générique — globalement très bon mais peut occasionnellement reformuler là où on voudrait juste corriger. Pour une correction strictement minimale, l'API Proofreader spécialisée serait meilleure (mais elle est en origin trial expirant le 19 mai 2026)

## Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| Popup affiche **Non supporté** | Chrome trop ancien | Mettre à jour Chrome 138+ |
| Popup affiche **Indisponible** | Hardware insuffisant (GPU/RAM) | Vérifier la config matérielle |
| Popup affiche **Téléchargement…** longtemps | Premier lancement, modèle en download (~2 Go) | Attendre, garder Chrome ouvert |
| Entrée du menu absente | Clic droit hors champ éditable / sélection | Cliquer-droit dans un textarea/input ou sélectionner du texte d'abord |
| Réponse contient des guillemets ou explications | Le LLM n'a pas suivi le system prompt | Cliquer à nouveau (variabilité du modèle) |

## Pour aller plus loin

Si vous voulez une correction encore plus fine (sans reformulation parasite), vous pouvez ajouter en bonus l'API Proofreader native :
- Origin trial actif jusqu'au 19 mai 2026 (Chrome 141-146)
- Lien : https://developer.chrome.com/origintrials/
- Recherchez "Proofreader API", inscrivez votre extension ID, ajoutez le token au manifest
- Implémentez un fallback : Proofreader si dispo, sinon Prompt API

C'est optionnel — l'extension actuelle marche très bien sans.
