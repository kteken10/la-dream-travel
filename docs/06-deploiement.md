# 6. Déploiement et configuration

## Démo en ligne

| Élément | Configuration |
|---|---|
| Adresse | https://travel.dissangkevin.work (CNAME chez Cloudflare vers Vercel, proxy désactivé) |
| Application | Vercel, région `dub1` (`vercel.json`), déployée à chaque push sur `main` |
| Base | Supabase, région `eu-west-1`, 11 migrations, données de démonstration |
| Paiement | Stripe en mode test, webhook vers `/api/webhooks/stripe` |
| Vols | Duffel en mode test et fournisseur simulé |

Cloudflare Workers a été écarté : Next.js 16 n'y passe que par l'adaptateur OpenNext, où `proxy.ts` est expérimental, et le plan gratuit limite chaque requête à 10 ms de calcul.

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | En ligne : Supabase > *Connect* > **Transaction pooler** (port 6543). En local : PostgreSQL de `npm run db:local`. |
| `GUEST_ACCESS_SECRET` | Signature des cookies invités, 32 caractères au moins. |
| `APP_URL` | Adresse publique, pour les liens de retour du paiement. |
| `SHOW_DEMO_ACCOUNTS` | Propose les comptes de démonstration sur la page de connexion. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Facultatives. `sk_test_…` et `whsec_…` ; une clé live est refusée. Sans elles : simulateur de paiement. |
| `DUFFEL_ACCESS_TOKEN` | Facultative. `duffel_test_…`. Sans elle : fournisseur simulé sur tous les trajets. |
| `PROVIDER_TIMEOUT_MS` | Délai maximal par fournisseur (8000 par défaut). |
| `FORCE_DEMO_PROVIDERS` | `true` ignore Stripe et Duffel (tests de bout en bout). |

Les valeurs ne sont jamais versionnées ; en ligne, les secrets sont des variables sensibles de Vercel.

## Mise en place

1. **Supabase** : créer le projet, puis appliquer le schéma et les données avec l'URI *Session pooler* (port 5432) :
   ```bash
   DATABASE_URL="postgresql://postgres.<projet>:<mot de passe>@<pooler>:5432/postgres" npm run db:migrate
   DATABASE_URL="..." npm run db:seed
   ```
   Les migrations appliquées sont suivies dans `supabase_migrations.schema_migrations`. `db:seed` est idempotent.
2. **Vercel** : importer le dépôt, renseigner les variables, choisir la région la plus proche de la base.
3. **Domaine** : ajouter le domaine dans Vercel, puis l'enregistrement CNAME chez le registraire (Cloudflare : « DNS only »).
4. **Stripe** (mode test) : *Developers* > *Webhooks*, endpoint `https://<domaine>/api/webhooks/stripe`, événements `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.processing`, `checkout.session.completed`, `checkout.session.expired`, `refund.updated`, `refund.failed`. Copier le secret dans `STRIPE_WEBHOOK_SECRET` et redéployer.
5. **Duffel** : jeton de test dans `DUFFEL_ACCESS_TOKEN`.

## Connexions à la base sur Vercel

`src/shared/db.ts` est réglé pour le pooler de Supabase en mode transaction et pour les fonctions serverless : pas de requêtes préparées, une requête à la fois par connexion, `query_timeout` de 15 s, et un nouveau pool après 20 s d'inactivité. Sans ces réglages, une page connectée sur cinquante environ restait bloquée : l'instance Vercel gelée entre deux requêtes gardait des connexions déjà fermées par le pooler.

## Points d'attention

- Le limiteur de connexions est en mémoire de chaque instance ; en production, il passerait dans PostgreSQL ou Redis.
- L'API de données de Supabase (PostgREST) n'est pas utilisée ; elle peut être désactivée. Elle ne donne de toute façon accès qu'à ce que la RLS autorise, c'est-à-dire rien sans session.
- Les demandes B2B de démonstration s'appuient sur des offres conservées 30 jours.
