# Amazon Stats (version navigateur)

Tableau de bord de tes commandes Amazon, entièrement dans le navigateur.
Aucun serveur ne reçoit tes données : l'archive est lue sur ton appareil et
la base SQLite est stockée dans IndexedDB.

## Utilisation

1. Ouvre l'application.
2. Va dans **Import** et dépose l'archive `.zip` de ta demande de données Amazon.
3. Pour retrouver tes données sur un autre appareil ou après avoir vidé le cache,
   utilise **Exporter la sauvegarde** puis **Restaurer une sauvegarde**.

## Développement

```bash
npm install
npm run dev     # serveur local
npm test        # tests de l'import et des calculs
npm run build   # vérification TypeScript et build de production
```

## Déploiement Vercel

Importe le dépôt dans Vercel. Le framework Vite est détecté automatiquement,
et `vercel.json` redirige les routes vers `index.html`.

## Limites

- Les données sont liées au navigateur : elles ne se synchronisent pas entre appareils.
- Vider les données du site dans le navigateur supprime la base : pense à exporter une sauvegarde.
- La logique de calcul est une réécriture de la version Python (même règles, mêmes SQL).

## Lancement avec Docker (Raspberry Pi ou autre)

Aucune installation de Node n'est nécessaire sur la machine : le build se fait dans le conteneur.

```bash
docker compose up -d --build
```

L'application est alors disponible sur **http://<adresse-de-la-machine>:8089**.
Depuis le Raspberry Pi lui-même : http://localhost:8089.

Pour arrêter : `docker compose down`. Pour mettre à jour après une modification du code : relance `docker compose up -d --build`.

Les données restent dans le navigateur de l'appareil qui ouvre la page, pas dans le conteneur.
