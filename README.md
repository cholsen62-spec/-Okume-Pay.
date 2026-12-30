# OKOUMÉ PAY × TCO DIGITAL HUB

Prototype web responsive de TCO Digital Hub, TCO Studio et OKOUMÉ PAY. L’interface statique est publiée par GitHub Pages depuis `index.html`; `app.js` et `styles.css` restent séparés pour conserver la politique CSP.

## Fonctionnalités disponibles

- Menus de synthèse, portefeuilles, transferts simulés, liens de référence, historique, Escrow, Agro-Trade, change, Business, Analyses, connexions, paramètres et mentions/FAQ.
- Bascule Mobile / bancaire et fiche carte de démonstration limitée aux quatre derniers chiffres; aucun CVV ou numéro complet n’est demandé.
- Données de démonstration conservées dans le stockage local du navigateur sous les clés `okp_v4_*`.
- Workflow GitHub Actions dans `.github/workflows/pages.yml`.
- API Node.js/Express/SQLite existante conservée séparément, notamment `/api/health` et les routes de comptes/demandes.
- `/api/checkout-link` produit une référence non payable; `/api/webhooks/psp` vérifie uniquement la signature HMAC et ne traite aucun mouvement financier.

## État réel des paiements

**Aucun prestataire de paiement n’est connecté.** Le prototype n’effectue ni paiement ni transfert. Les liens créés sont des références non payables; les soldes sont locaux et fictifs. Il n’y a pas de cartes émises, d’IBAN/BIC stockés, de change exécutable ou de fonds en séquestre. N’y saisissez aucun numéro complet de carte, CVV, secret API ou identifiant bancaire.

Un lancement financier exige notamment des contrats et identifiants officiels de prestataires, les intégrations documentées côté serveur, des webhooks signés et idempotents, le rapprochement, une analyse réglementaire par territoire et des contrôles KYC/AML adaptés. Les références de moyens de paiement dans l’interface sont des pistes d’intégration, pas des partenariats acquis.

PayPal Commerce, Stripe, Flutterwave et Paystack sont présentés comme prestataires à évaluer/connecter, pas comme intégrations actives ou partenariats. Ce prototype ne constitue pas un service financier autorisé ni un produit prêt à encaisser des fonds.

## Démarrage local

Prérequis : Node.js 20+ et npm.

```sh
npm install
cp .env.example .env
npm start
```

Ouvrir <http://localhost:3000>. Le prototype utilise des données locales de démonstration; aucune création de compte n’est requise dans cette interface.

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

Le workflow Pages construit le site à chaque push sur `main`. Dans GitHub, choisir **Settings → Pages → Build and deployment → Source: GitHub Actions**. Pour le serveur Express, utiliser HTTPS et un disque persistant pour SQLite. Faire vérifier les mentions légales par un conseil compétent avant diffusion.

Pour Cloudflare Pages, choisir la racine du dépôt comme répertoire du projet, le préréglage **None**, la commande de construction `npm run build` et le répertoire de sortie `dist`. Le champ de commande Cloudflare doit contenir uniquement la commande shell, et non une instruction en langage naturel. Ce build publie l’interface statique; l’API Express reste un déploiement séparé.

## Déploiement du serveur (optionnel)

1. Placer ce dossier dans un dépôt GitHub et le connecter à Render via le Blueprint `render.yaml`.
2. Définir `APP_ORIGIN` avec l’URL publique exacte du service.
3. Vérifier le disque persistant `/var/data`, HTTPS et `/api/health`.
4. Faire une sauvegarde et un essai de restauration avant toute diffusion publique.

L’interface Pages est statique; le serveur Express est un déploiement distinct. La configuration d’une URL de backend dans l’interface ne rend pas les paiements actifs et ne transmet aucun identifiant sensible.

## API

| Méthode | Route | Accès | Effet |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Santé du service |
| POST | `/api/checkout-link` | Public, limité en débit | Génère une référence sans checkout réel |
| POST | `/api/webhooks/psp` | Signature HMAC requise | Vérifie et accuse réception; aucun traitement financier |
| POST | `/api/auth/register` | Public | Crée un compte |
| POST | `/api/auth/login` | Public | Ouvre une session |
| POST | `/api/auth/logout` | Session | Révoque la session |
| GET | `/api/me` | Public/session | Profil courant ou `null` |
| GET | `/api/dashboard` | Session | Demandes et capacités désactivées |
| GET/POST | `/api/payment-requests` | Session | Liste ou crée une référence non payable |
| GET | `/api/payment-requests/:token` | Public | Détails d’une demande non payable |

Pour tester le webhook en local, définir un `OKP_WEBHOOK_SECRET` non vide côté serveur avant d’utiliser `scripts/smoke-test.sh`. Ne réutilisez pas de secret dans le dépôt. `ALLOWED_ORIGIN` doit contenir l’origine exacte de l’interface publique, sans chemin ni barre oblique finale.
