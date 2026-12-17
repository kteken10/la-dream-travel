"use client";

import { Pencil } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateMemberAction } from "@/app/entreprise/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Alert } from "@/components/ui/surfaces";

type Member = { membershipId: string; fullName: string; role: "org_admin" | "manager" | "collaborator"; approvalLimitCents: number | null; active: boolean };

const roles = [
  { value: "collaborator", label: "Collaborateur", help: "Demande ses voyages, voit les siens." },
  { value: "manager", label: "Manager", help: "Approuve les demandes de l'équipe jusqu'à son plafond, règle les réservations." },
  { value: "org_admin", label: "Administrateur", help: "Comme un manager, sans plafond par défaut, et gère les membres." },
] as const;

/** Modifier le rôle, le plafond d'approbation ou l'accès d'un membre. La base refuse ce que l'interface ne propose pas. */
export function MemberEditor({ member, self }: { member: Member; self: boolean }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<string>(member.role);
  const [limit, setLimit] = useState(member.approvalLimitCents === null ? "" : String(member.approvalLimitCents / 100));
  const [active, setActive] = useState(member.active);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      setError(null);
      const r = await updateMemberAction({ membershipId: member.membershipId, role, limit: role === "collaborator" ? "" : limit, active });
      if (!r.ok) return setError(r.error.message);
      toast.success(`${member.fullName} : accès mis à jour`);
      setOpen(false);
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label={`Modifier ${member.fullName}`}>
          <Pencil aria-hidden />
          Modifier
        </Button>
      </DialogTrigger>
      <DialogContent
        title={member.fullName}
        description="Rôle, plafond d'approbation et accès à l'espace entreprise."
        footer={
          <>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Annuler
              </Button>
            </DialogClose>
            <Button type="button" onClick={save} loading={pending}>
              Enregistrer
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {self && <Alert tone="info">Vous ne pouvez pas modifier votre propre rôle ni désactiver votre accès : demandez-le à un autre administrateur.</Alert>}
          <Field label="Rôle" hint={roles.find((r) => r.value === role)?.help}>
            <Select value={role} onChange={(e) => setRole(e.target.value)} disabled={self}>
              {roles.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          {role !== "collaborator" && (
            <Field label="Plafond d'approbation (€)" hint="Au-delà, la demande doit être approuvée par un administrateur. Vide : aucun plafond." optional>
              <Input value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" placeholder="Ex. : 1500" className="tabular" />
            </Field>
          )}
          <label className="flex items-start gap-3 text-sm text-ink">
            <Checkbox checked={active} onChange={(e) => setActive(e.target.checked)} disabled={self} />
            <span>
              Accès actif
              <span className="block text-[13px] text-ink-3">Désactivé, le compte ne voit plus rien de l&apos;entreprise ; son historique est conservé.</span>
            </span>
          </label>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
