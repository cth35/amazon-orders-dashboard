# Déployer sur Vercel depuis PowerShell

Toutes les commandes se lancent dans PowerShell, depuis le dossier du projet
(celui qui contient `package.json`).

## 0. Prérequis

- Node.js 20 ou plus récent installé (`node -v` doit afficher une version).
- Un compte Vercel (https://vercel.com).

Si `node` n'est pas reconnu, redémarre VS Code ou PowerShell après l'installation de Node.

## 1. Installer les dépendances

```powershell
npm install
```

## 2. Vérifier que le build passe en local

```powershell
npm run build
```

Si cette étape échoue, le déploiement échouera aussi. Corrige l'erreur avant de continuer.

## 3. Se connecter à Vercel (une seule fois)

```powershell
npx.cmd vercel login
```

Le `.cmd` évite le blocage de PowerShell sur les scripts `npx.ps1`.
Choisis la méthode de connexion, puis valide dans le navigateur.

## 4. Premier déploiement

```powershell
npx.cmd vercel
```

Réponses aux questions :

| Question | Réponse |
|---|---|
| Set up and deploy? | `y` |
| Which scope? | ton compte |
| Link to existing project? | `n` |
| Project name? | `amazon-stats-web` (ou un autre nom) |
| In which directory is your code located? | `./` (Entrée) |
| Customize settings? | `N` (Entrée) |

Vercel détecte Vite, lance le build et affiche une URL de **preview**.

## 5. Mise en production

```powershell
npx.cmd vercel --prod
```

L'URL affichée est l'adresse publique à partager.

## 6. Republier après une mise à jour

Depuis le même dossier, après avoir remplacé les fichiers par la nouvelle archive :

```powershell
npm install
npm run build
npx.cmd vercel --prod
```

Vercel reconnaît le projet déjà lié (dossier `.vercel`) et ne repose pas les questions.

## Dépannage

- **« npm.ps1 ne peut pas être chargé »** : utilise `npm.cmd` à la place de `npm`, ou exécute
  `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` une fois.
- **« node n'est pas reconnu »** : ferme et rouvre PowerShell et VS Code. Si ça persiste, redémarre Windows.
- **Le build échoue sur Vercel mais pas en local** : vérifie que `package-lock.json` est bien présent et à jour (`npm install` le met à jour).
- **Les données ne sont pas sur Vercel** : c'est normal. Chaque utilisateur importe son archive dans son propre navigateur.
