# 9. Déploiement de la démo en ligne

## 9.1 Cible

| Élément | Choix | Pourquoi |
|---|---|---|
| Application | **Vercel** (plan gratuit), région `dub1` (Dublin, fixée par `vercel.json`) | Next.js 16 pris en charge tel quel (Cache Components, `proxy.ts`, `after()`), sans adaptateur. Déploiement à chaque push sur `main`. |
| Base de données | **Supabase**, projet dédié, région *West EU (Ireland)* | Même région que les fonctions Vercel : quelques millisecondes par requête SQL. |
| Adresse | `https://travel.dissangkevin.work`, domaine géré chez **Cloudflare** | Le domaine reste chez Cloudflare ; un enregistrement CNAME désigne Vercel. |
| Paiements | **Stripe en mode test**, compte dédié à la démo | La page de paiement porte la marque L.A Dream Travel, fixée à chaque session de paiement (`branding_settings`) : elle ne dépend pas des réglages du compte Stripe. Sans clé Stripe, la démo utilise le simulateur de paiement, signalé comme tel dans le bandeau. |
| Vols | **Duffel en mode test** + fournisseur simulé | À côté de Duffel, le fournisseur simulé ne propose des vols que sur Paris → Lisbonne et Paris → Rome. Sans jeton Duffel, il répond sur tous les trajets. |

**Alternative écartée : Cloudflare Workers.** Next.js n'y fonctionne qu'à travers l'adaptateur OpenNext :

- le `proxy.ts` de Next.js 16 n'y est pris en charge qu'à titre expérimental ;
- le plan gratuit limite chaque requête à 10 ms de calcul, ce qui est trop court pour un rendu serveur ;
- la connexion PostgreSQL devrait être ouverte à chaque requête (Hyperdrive).

Le gain, tout héberger chez le même fournisseur, ne justifiait pas ces risques à quelques heures de la remise.

## 9.2 Variables d'environnement

| Variable | Obligatoire | Valeur en ligne |
|---|:-:|---|
| `DATABASE_URL` | oui | Supabase > *Connect* > **Transaction pooler** (port 6543) : adapté aux fonctions serverless. L'application s'y adapte dans `src/shared/db.ts` : pas de requêtes préparées, une requête à la fois par connexion, délai maximal par requête, et nouveau pool après 20 s d'inactivité (voir §9.5). |
| `GUEST_ACCESS_SECRET` | oui | 32 caractères aléatoires au moins (signature des accès invités). |
| `APP_URL` | oui | `https://travel.dissangkevin.work` (liens de retour de paiement). |
| `SHOW_DEMO_ACCOUNTS` | non | `true` : la page de connexion propose les comptes de démonstration. |
| `STRIPE_SECRET_KEY` | non | Clé de test `sk_test_…`. Une clé `sk_live_` est refusée au démarrage. |
| `STRIPE_WEBHOOK_SECRET` | avec Stripe | `whsec_…` de l'endpoint créé au §9.3, étape 6. |
| `DUFFEL_ACCESS_TOKEN` | non | Jeton `duffel_test_…`. Un jeton `duffel_live_` est refusé. |
| `PROVIDER_TIMEOUT_MS` | non | 8000 par défaut. |

Aucune valeur n'est versionnée. En local, `scripts/set-secrets.ps1` les range dans les variables d'environnement de l'utilisateur Windows (saisie masquée), puis `npm run env:local` écrit `.env.local`, ignoré par Git.

## 9.3 Étapes

| # | Étape | Qui |
|---|---|---|
| 1 | Créer le projet Supabase `la-dream-travel` (ici *West EU (Ireland)*, d'où la région Vercel `dub1`), et noter le mot de passe de la base. | Propriétaire |
| 2 | Lancer `scripts\set-secrets.ps1` : il demande l'URI **Session pooler** de Supabase (pour les migrations) et, s'ils existent, les clés Stripe et Duffel de test. Variante : `-DbPassword -PoolerHost aws-N-<région>.pooler.supabase.com` ne demande que le mot de passe et compose l'URI. | Propriétaire |
| 3 | `npm run env:local`, puis `npm run db:migrate` et `npm run db:seed` : schéma, fonctions, politiques RLS et données de démonstration. Contrôle : `select count(*) from travel_requests` renvoie 9. | Développeur |
| 4 | Vercel > *Add New Project* > importer `la-dream-travel` depuis GitHub. Renseigner les variables du §9.2, puis déployer. | Propriétaire (accès GitHub et Vercel), ou développeur avec la CLI Vercel |
| 5 | Vercel > *Settings* > *Domains* : ajouter `travel.dissangkevin.work`. Chez Cloudflare > *DNS* : enregistrement `CNAME travel` vers la cible indiquée par Vercel, proxy **désactivé** (nuage gris, « DNS only ») pour que Vercel émette le certificat HTTPS. | Propriétaire |
| 6 | Avec Stripe : Stripe (mode test) > *Developers* > *Webhooks* > endpoint `https://travel.dissangkevin.work/api/webhooks/stripe`, évènements `checkout.session.completed`, `checkout.session.expired`, `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.processing`, `refund.updated`, `refund.failed`. Copier le secret `whsec_…` dans Vercel, puis redéployer. | Propriétaire ou développeur |
| 7 | Recette en ligne : parcours invité avec le prix qui passe de 430 € à 495 €, les 6 scénarios du laboratoire de paiement, l'approbation B2B, une facture puis un avoir. | Développeur |

## 9.4 État de la démo (17 décembre 2026, 21 h)

| Élément | État |
|---|---|
| Adresse | **https://travel.dissangkevin.work**, certificat HTTPS émis par Vercel |
| Application | Vercel, région `dub1`, déployée à chaque push sur `main` |
| Base | Supabase `eu-west-1`, 11 migrations appliquées, données de démonstration chargées. RLS active sur les 18 tables publiques ; aucune n'est lisible sans connexion. |
| DNS | Cloudflare : `CNAME travel` vers la cible Vercel, proxy désactivé (DNS only) |
| Paiement | **Stripe en mode test**. Webhook `https://travel.dissangkevin.work/api/webhooks/stripe` créé par l'API Stripe, version d'API `2026-11-18.endive` (celle du SDK), avec les 7 évènements de l'étape 6. Clé et secret du webhook rangés dans Vercel en valeurs sensibles. |
| Vols | **Duffel en mode test** et fournisseur simulé, interrogés en parallèle ; le second ne répond que sur les trajets des cas imposés. Jeton rangé dans Vercel en valeur sensible. |

Recette faite en ligne, dans un navigateur, avec Stripe et Duffel branchés :
- **les 6 scénarios du laboratoire de paiement**, conformes, avec de vrais PaymentIntents de test et les notifications envoyées par Stripe au webhook de production ;
- **un vol Duffel réel** (Transavia, Paris → Lisbonne) payé sur la page Stripe : notification reçue, billet émis chez Duffel (commande de test), réservation confirmée ;
- **le cas imposé 430 → 495 €** : changement de prix annoncé, accepté, puis 495 € payés sur la page Stripe ; sur mobile, vérifié jusqu'à l'ouverture de la page Stripe à 495 € ;
- **un remboursement partiel** de 20 € : remboursement Stripe réussi, avoir émis ;
- résultats des deux fournisseurs fusionnés et triés par prix ; Paris → Londres sans vol simulé ; liens *Scénarios de démo* ouverts sur les vols X1 430 et X2 412 ;
- sur téléphone (402 px, moteur de Safari) : aucun champ sous 16 px et aucune page qui glisse de côté ;
- lors de la première recette, avant le branchement de Stripe et Duffel : indicateurs de l'agence équilibrés, approbation bloquée au-delà du plafond, isolation entre entreprises, back-office redirigé vers la connexion sans session.

En local, avec la Stripe CLI : carte refusée puis acceptée dans la même session de paiement, et paiement d'une demande d'entreprise approuvée (facture au nom de l'entreprise).

Durcissement possible : l'application n'utilise pas l'API de données de Supabase (PostgREST). Elle peut être désactivée dans Supabase, ce qui retire un point d'entrée inutile. Aujourd'hui, elle ne donne de toute façon accès qu'à ce que la RLS autorise.

## 9.5 Après la mise en ligne

- **Remettre la démo à zéro** : le script `npm run db:seed` est idempotent ; il recrée ce qui manque sans dupliquer. Pour repartir de zéro, recréer la base puis relancer les étapes 3 et 4.
- **Connexions à la base sur Vercel** : lors de la recette finale, environ une page connectée sur cinquante est restée bloquée plus de 30 s avant de répondre normalement au second essai. Deux causes sont documentées : l'instance Vercel gelée entre deux requêtes, qui garde des connexions que le pooler a fermées entre-temps (guide Supabase « CONNECT_TIMEOUT or hanging queries in Serverless Functions »), et Supavisor en mode transaction, qui peut ne pas répondre à des requêtes envoyées à la suite sur une même connexion (documentation de postgres.js). `src/shared/db.ts` traite les deux : un nouveau pool après 20 s d'inactivité, une seule requête à la fois par connexion, et `query_timeout` (15 s) qui fait échouer une requête restée sans réponse et remplace sa connexion.
- **Limitation des connexions** : le compteur est en mémoire de chaque instance Vercel. Il protège contre les essais en rafale sur une instance, pas contre une attaque répartie ; en production, il passerait dans une table PostgreSQL ou dans Redis (voir [05-securite-roles-permissions.md](05-securite-roles-permissions.md), §5.5).
- **Offres de démonstration** : les demandes B2B de démonstration s'appuient sur des offres conservées 30 jours, pour rester décidables pendant l'évaluation. Au-delà, relancer `npm run db:seed` sur une base neuve.
