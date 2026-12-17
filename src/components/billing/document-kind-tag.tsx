import { Badge } from "@/components/ui/surfaces";
import { documentKindLabels, type DocumentKind } from "@/modules/invoicing/domain/documents";

/** Une facture se lit en encre, un avoir en bleu ciel : deux natures, pas deux états. */
export function DocumentKindTag({ kind, className }: { kind: DocumentKind; className?: string }) {
  return (
    <Badge tone={kind === "credit_note" ? "sky" : "neutral"} className={className}>
      {documentKindLabels[kind]}
    </Badge>
  );
}
