# OKOUME PAY

Plateforme web responsive de gestion de comptes entreprise et de demandes commerciales, construite avec Node.js 20+, Express et SQLite.

## Fonctionnalités disponibles

- Création de compte et connexion avec mot de passe haché, sessions HttpOnly et limitation des tentatives.
- Demandes commerciales persistantes, privées au compte propriétaire, avec identifiants et liens partageables.
- Interface responsive en français : vue d’ensemble, demandes, commerce/agro, connexions de paiement et paramètres.
- Vérifications serveur, sorties échappées, en-têtes de sécurité, origine contrôlée et réponses d’erreur sobres.
- Endpoint santé `/api/health`, stockage SQLite persistant et configuration Render/Docker.

## État réel des paiements

**Aucun prestataire de paiement n’est connecté.** L’application ne traite ni PayPal, ni Airtel Money, ni MTN MoMo, ni carte Visa/Mastercard. Les liens créés sont des références commerciales non payables. Il n’y a pas de soldes, débits, transferts, encaissements, cartes émises, IBAN, change exécutable ou fonds en séquestre. Aucune donnée de carte bancaire ne doit être saisie dans l’application.

Un lancement financier exige notamment des contrats et identifiants officiels de prestataires, les intégrations documentées côté serveur, des webhooks signés et idempotents, le rapprochement, une analyse réglementaire par territoire et des contrôles KYC/AML adaptés. Les références de moyens de paiement dans l’interface sont des pistes d’intégration, pas des partenariats acquis.

Ce projet est une fondation logicielle publiable en tant qu’outil de gestion, mais il ne constitue pas un service financier autorisé ni un produit de paiement prêt à encaisser des fonds.

## Démarrage local

Prérequis : Node.js 20+ et npm.

```sh
npm install
cp .env.example .env
npm start
```

Ouvrir <http://localhost:3000>, puis créer un compte. Il n’existe pas de compte de démonstration préchargé ni de mot de passe intégré au code.

```sh
npm test
```

## Configuration

| Variable | Usage |
| --- | --- |
| `NODE_ENV` | `development` ou `production` |
| `PORT` | Port HTTP du serveur |
| `DATABASE_PATH` | Emplacement de la base SQLite persistante |
| `APP_ORIGIN` | Origine publique canonique, utilisée pour générer les liens |
| `SESSION_COOKIE_NAME` | Nom du cookie de session |

En production, servir derrière HTTPS et utiliser un disque persistant pour SQLite. Le cookie de session est alors `Secure`. Ajouter les coordonnées officielles et faire valider les mentions légales avec un conseil compétent avant diffusion.

## Déploiement Render

1. Placer ce dossier dans un dépôt GitHub et le connecter à Render via le Blueprint `render.yaml`.
2. Définir `APP_ORIGIN` avec l’URL publique exacte du service.
3. Vérifier le disque persistant `/var/data`, HTTPS et `/api/health`.
4. Faire une sauvegarde et un essai de restauration avant toute diffusion publique.

Le dépôt n’est pas publié automatiquement par ces fichiers. Il faut un dépôt et un compte d’hébergement pour obtenir une URL publique réelle.

## API

| Méthode | Route | Accès | Effet |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Santé du service |
| POST | `/api/auth/register` | Public | Crée un compte |
| POST | `/api/auth/login` | Public | Ouvre une session |
| POST | `/api/auth/logout` | Session | Révoque la session |
| GET | `/api/me` | Public/session | Profil courant ou `null` |
| GET | `/api/dashboard` | Session | Demandes et capacités désactivées |
| GET/POST | `/api/payment-requests` | Session | Liste ou crée une référence non payable |
| GET | `/api/payment-requests/:token` | Public | Détails d’une demande non payable |
