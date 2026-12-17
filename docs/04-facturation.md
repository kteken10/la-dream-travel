# 4. Facturation

Réponse à la question d'entretien : numérotation sans trou, documents non modifiables, corrections traçables. Code : `supabase/migrations/20261217130000_invoicing.sql` et `src/modules/invoicing/`.

## Règles

- **R-FACT-1** : numérotation continue, sans trou ni doublon, par série et par année : `F-2026-000042` (factures), `AV-2026-000003` (avoirs). L'année est celle de l'émission, heure de Paris.
- **R-FACT-2** : un document émis ne peut plus être modifié ni supprimé.
- **R-FACT-3** : une correction passe par un avoir qui référence la facture ; le cumul des avoirs ne dépasse jamais le facturé.
- **R-FACT-4** : chaque émission est tracée (qui, quand, pourquoi, quel paiement ou remboursement).
- **R-FACT-5** : encaissements et documents se rapprochent : encaissé − remboursé = facturé − avoirs.

## Numérotation

| Approche | Problème |
|---|---|
| `MAX(numero) + 1` | Deux émissions simultanées lisent le même maximum : doublon ou erreur. |
| `SEQUENCE` | `nextval()` n'est pas annulé si la transaction échoue : un trou par échec. |
| **Compteur verrouillé (retenu)** | Une ligne par série et par année dans `document_counters`, incrémentée dans la même transaction que l'insertion du document. Le verrou de ligne sérialise les émissions ; un échec annule aussi l'incrément. |

`app.emit_document` fait tout dans une transaction : incrément du compteur, copie figée du vendeur, du client et des lignes, empreinte, insertion, historique (`audit_logs`) et événement pour la comptabilité (`domain_events`). Un déclencheur interdit au compteur de reculer ou de sauter. Il n'existe pas de brouillon numéroté : le numéro est attribué quand le document devient définitif.

## Immutabilité

1. Déclencheurs `BEFORE UPDATE OR DELETE` et `BEFORE TRUNCATE` sur `invoices` et `invoice_lines` : ils s'appliquent à tous les rôles, propriétaire compris.
2. Privilèges d'écriture retirés aux rôles applicatifs ; aucune politique RLS d'écriture.
3. Chaînage : `hash = SHA-256(hash précédent + contenu canonique)`. `app.verify_invoice_chain` recalcule la chaîne ; une altération faite en désactivant les déclencheurs devient détectable. Le contrôle de la chaîne est proposé dans `/admin/factures`.

## Quand un document est émis

| Événement | Document |
|---|---|
| Paiement conforme | Facture, dans la même transaction que le passage à « Payée » |
| Montant différent | Rien tant qu'un agent n'a pas tranché (`app.accept_review`) |
| Remboursement confirmé | Avoir du montant remboursé, lié au remboursement |
| Double encaissement remboursé | Pas d'avoir : ce montant n'avait pas été facturé |
| Erreur sans remboursement | Avoir total puis facture de remplacement (`app.correct_invoice`), réservé à l'administrateur |

Une demande d'entreprise est facturée à l'entreprise.

## Limites

- La TVA n'est pas détaillée : billet et frais de service sont sur des lignes distinctes (régime de la marge des agences de voyages), à valider par un expert-comptable.
- Les mentions de l'émetteur sont celles d'une entité de démonstration, et chaque document le dit.
- Pas d'export Factur-X.

## Preuves (`tests/integration/invoicing.test.ts`, 20 tests)

20 paiements simultanés reçoivent 20 numéros consécutifs ; une émission annulée ne consomme pas de numéro ; modification refusée même au propriétaire ; altération contournant les déclencheurs détectée par la chaîne ; avoirs plafonnés ; correction par avoir total puis facture de remplacement ; rembourser un double encaissement n'émet pas d'avoir.
