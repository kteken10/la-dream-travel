# 6. Facturation

## 6.1 Exigences

| Règle | Exigence |
|---|---|
| **R-FACT-1** | Numérotation séquentielle, **sans trou ni doublon**, à l'intérieur de chaque série et de chaque année |
| **R-FACT-2** | Une facture émise ne peut plus être modifiée ni supprimée |
| **R-FACT-3** | Une correction passe par un **avoir** qui référence la facture d'origine. Le cumul des avoirs ne dépasse jamais le montant facturé. |
| **R-FACT-4** | Chaque émission et chaque correction est tracée : qui, quand, pourquoi, et quel paiement ou remboursement en est la cause |
| **R-FACT-5** | Les paiements, les réservations et les documents comptables restent cohérents et peuvent être rapprochés |

## 6.2 Périmètre de numérotation

| Série | Documents | Format | Exemple |
|---|---|---|---|
| `F` | Factures | `F-{année}-{numéro sur 6 chiffres}` | `F-2026-000042` |
| `AV` | Avoirs | `AV-{année}-{numéro sur 6 chiffres}` | `AV-2026-000003` |

- Chaque couple série et année a son propre compteur, qui repart à 1 chaque année.
- L'année est celle de la date d'émission, à l'heure de Paris.
- Avoir plusieurs séries est admis, à condition que chacune reste chronologique et continue.

## 6.3 Pourquoi ni `MAX(numero) + 1`, ni une `SEQUENCE`

| Approche | Problème |
|---|---|
| `MAX(numero) + 1` | Deux émissions simultanées lisent le même maximum, ce qui produit un doublon, ou une erreur d'unicité puis une nouvelle tentative. Une suppression rouvrirait aussi un trou. |
| `SEQUENCE` PostgreSQL | `nextval()` n'est **pas annulé** quand la transaction échoue. Chaque échec consomme un numéro et laisse un **trou**. |
| **Compteur verrouillé (retenu)** | Une ligne par série et par année dans `document_counters`. Elle est incrémentée **dans la même transaction** que l'insertion de la facture. Le verrou sur cette ligne fait passer les émissions concurrentes l'une après l'autre. Si la transaction échoue, l'incrément est annulé avec elle, donc aucun trou. |

## 6.4 Émission d'une facture, en une seule transaction

```sql
-- issue_invoice(p_booking_id), une fonction SQL appelée par le serveur (extrait commenté)
select * from bookings where id = p_booking_id for update;          -- 1. verrou de la réservation
-- 2. contrôles : statut payé ou confirmé, aucune facture déjà émise (index unique partiel)
insert into document_counters (series, year, last_number)
  values ('F', v_year, 0) on conflict do nothing;                    -- 3. compteur de l'année
update document_counters set last_number = last_number + 1
  where series = 'F' and year = v_year
  returning last_number into v_number;                               -- 4. verrou ligne + numéro
select hash into v_prev_hash from invoices
  where series = 'F' and year = v_year and number = v_number - 1;    -- 5. chaînage
v_hash := encode(digest(v_prev_hash || v_canonical_content, 'sha256'), 'hex');
insert into invoices (...) values (...);                             -- 6. facture et lignes
insert into invoice_lines (...) ...;
insert into audit_logs (...) ...;                                    -- 7. traçabilité
insert into domain_events (type, payload) values ('invoice.issued', ...); -- 8. vers la comptabilité
-- La validation finale rend le tout visible d'un coup. Toute erreur annule tout, numéro compris.
```

**Contenu figé à l'émission.** Une facture n'est jamais recalculée à partir de données vivantes. Les informations du vendeur, du client facturé, les lignes et les totaux sont recopiés à l'émission, puis l'affichage et l'impression se font à partir de cette copie.

## 6.5 Immutabilité

1. **Déclencheur** `BEFORE UPDATE OR DELETE` sur `invoices` et `invoice_lines`, plus un déclencheur `BEFORE TRUNCATE`. Toute tentative lève l'exception « Document émis : modification interdite ». Ce verrou vaut aussi pour la clé de service, car un déclencheur s'applique à tous les rôles applicatifs.
2. **Privilèges** : `UPDATE`, `DELETE` et `TRUNCATE` sont retirés aux rôles `anon`, `authenticated` et `service_role`. Aucune politique RLS n'autorise l'écriture.
3. **Chaînage par empreinte** : chaque document porte `hash = SHA-256(hash précédent + contenu canonique)`. La fonction `verify_invoice_chain(series, year)` recalcule toute la chaîne. Une altération faite par un superutilisateur de la base, seul capable de désactiver un déclencheur, devient ainsi **détectable**.
4. **Pas d'état « brouillon numéroté »** : une facture n'existe en base qu'une fois émise. Le numéro est donc attribué au moment où le document devient définitif.

## 6.6 Corrections par avoir

```mermaid
flowchart LR
  P[Paiement encaissé] --> F[Facture F-2026-000042<br/>495,00 €]
  R1[Remboursement partiel<br/>Stripe · 100 €] --> A1[Avoir AV-2026-000003<br/>100,00 € → F-2026-000042]
  R2[Remboursement du solde<br/>395 €] --> A2[Avoir AV-2026-000004<br/>395,00 € → F-2026-000042]
  F -.corrigée par.-> A1 & A2
```

- `issue_credit_note(p_invoice_id, p_amount_cents, p_reason, p_refund_id)` verrouille la facture d'origine et vérifie que `somme des avoirs + p_amount_cents ≤ total facturé`. L'avoir est ensuite numéroté dans la série `AV`, selon le même mécanisme que la facture.
- Un remboursement Stripe confirmé émet automatiquement l'avoir correspondant, avec un lien vers le remboursement.
- Pour une erreur de facturation sans remboursement (une adresse, par exemple) : un avoir total, puis une nouvelle facture correcte. Les deux documents restent liés et visibles.

## 6.7 Traçabilité et rapprochement

- Le journal `audit_logs` reçoit les actions `invoice.issued`, `credit_note.issued` et `invoice.chain_verified`, avec l'acteur et la cause (paiement, remboursement ou décision d'un agent).
- La fiche d'une réservation présente le rapprochement : encaissé (paiements réussis) − remboursé = facturé − avoirs.
  - Un écart affiche un indicateur « À vérifier ».
  - Le tableau de bord de l'agence liste les réservations en écart.
- Les événements `invoice.issued` et `credit_note.issued` (file `domain_events`) contiennent ce qu'un logiciel comptable doit recevoir : numéro de pièce, date, client, montants et référence de la réservation.

## 6.8 Moment de l'émission

| Événement | Document |
|---|---|
| Paiement réussi, montant conforme | Facture, émise dans la même transaction que le passage à « Payée » |
| Paiement réussi, montant différent | Aucun document tant qu'un agent n'a pas tranché (validation, ou remboursement) |
| Remboursement confirmé | Avoir du montant remboursé |
| Émission du billet refusée par le fournisseur | Remboursement intégral, puis avoir intégral |

## 6.9 Limites assumées

- **Traitement fiscal simplifié** : la TVA n'est pas détaillée. Le prix du billet et les frais de service apparaissent sur des lignes distinctes, en référence au régime particulier des agences de voyages (TVA sur la marge). Ce point est **à valider par un expert-comptable** avant tout usage réel.
- **Mentions légales** : les mentions de l'émetteur sont celles d'une entité de démonstration. Chaque document porte la mention « Document de démonstration, sans valeur comptable ».
- **Évolution prévue** : export au format de facture électronique Factur-X, pour les échanges entre entreprises.

## 6.10 Mise en œuvre et preuves

| Exigence | Où | Prouvé par (tests/integration/invoicing.test.ts) |
|---|---|---|
| R-FACT-1, sans trou ni doublon | `app.emit_document` : ligne de `document_counters` verrouillée dans la transaction ; déclencheur qui interdit au compteur de reculer, sauter ou disparaître | « 20 paiements simultanés reçoivent 20 numéros consécutifs », « une émission annulée ne consomme pas de numéro », « refuse de faire reculer ou sauter le compteur » |
| R-FACT-2, immuable | déclencheurs `invoices_immutable`, `invoice_lines_immutable` (+ `TRUNCATE`), privilèges retirés à `authenticated` et `service_role`, empreinte chaînée vérifiée par `app.verify_invoice_chain` | « refuse toute modification… même au propriétaire », « retire l'écriture aux rôles applicatifs », « détecte une altération faite en contournant les déclencheurs » |
| R-FACT-3, avoirs plafonnés | `app.issue_credit_note` (verrou de la facture d'origine) ; `app.complete_refund` émet l'avoir de la part facturée qui n'est plus encaissée | « un remboursement partiel émet un avoir… », « le cumul des avoirs ne dépasse jamais le facturé », « rembourser un double encaissement n'émet pas d'avoir » |
| R-FACT-4, traçabilité | `audit_logs` (`invoice.issued`, `credit_note.issued`, `invoice.chain_verified`, `refund.*`), colonne `cause`, auteur et motif ; `domain_events` pour la comptabilité | « émet la facture dans la même transaction… », « corrige une facture par un avoir total puis une facture de remplacement » |
| R-FACT-5, rapprochement | `app.booking_ledger` ; fiche réservation (encaissé net / facturé net) ; page « Factures et avoirs » (écarts) | « un remboursement partiel… » (grand livre), tests unitaires de `reconcile` |

**Remboursements.** `app.begin_refund` verrouille le paiement et réserve le montant (demandes en cours comprises) ; le prestataire est appelé hors transaction avec une clé d'idempotence propre à la demande ; `app.complete_refund` applique sa réponse une seule fois. Une réponse perdue laisse la demande « en cours » et la relance réutilise la même clé (test « une réponse perdue laisse la demande en cours »). Avec Stripe, une demande restée en attente est conclue par la notification `refund.updated` ou `refund.failed`.

**Décision d'un agent.** Sur une réservation « À vérifier », `app.accept_review` règle et facture uniquement si l'encaissé net égale le montant attendu ; sinon l'écart doit d'abord être remboursé. Rôles : un agent valide, seul l'administrateur plateforme rembourse ou corrige une facture (`src/modules/access/permissions.ts`).

**Reprise.** Les réservations déjà réglées avant la mise en place de la facturation reçoivent leur facture à la migration, avec la cause « Reprise de l'existant ».
