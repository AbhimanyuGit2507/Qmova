import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Trash2 } from "lucide-react";
import { fetchApi } from "@/lib/api";
import {
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  Field,
  Input,
  Notice,
} from "@/components/ui";

interface Props {
  customerId: string;
  name: string;
  phone?: string | null;
  erased?: boolean;
  onErased?: () => void;
}

/** Export and erase controls. Render for owners and admins only. */
export function CustomerDataSection({
  customerId,
  name,
  phone,
  erased,
  onErased,
}: Props) {
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");

  const exportMutation = useMutation({
    mutationFn: () => fetchApi(`/customers/${customerId}/export`),
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `customer-${customerId.slice(0, 8)}-export.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Export downloaded");
    },
    onError: () => toast.error("Could not export this customer"),
  });

  const eraseMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/customers/${customerId}/erase`, {
        method: "POST",
        body: JSON.stringify({ confirm: typed.trim() }),
      }),
    onSuccess: () => {
      toast.success("Personal data erased");
      setOpen(false);
      setTyped("");
      void queryClient.invalidateQueries({ queryKey: ["customer"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-timeline"] });
      onErased?.();
    },
    onError: (e: Error) => toast.error(e.message || "Erasure failed"),
  });

  const target = name || phone || "";
  const matches =
    typed.trim().length > 0 &&
    typed.trim().toLowerCase() === target.trim().toLowerCase();

  return (
    <section
      className="rounded-2xl border border-danger/30 bg-danger-soft/40 p-4"
      aria-labelledby="cust-data-heading"
    >
      <h3
        id="cust-data-heading"
        className="text-xs font-bold uppercase tracking-wider text-danger"
      >
        Data and privacy
      </h3>
      <p className="mt-1 text-xs text-on-surface-variant">
        Export everything held about this customer, or erase their personal
        data. Payment totals are kept for accounting.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          loading={exportMutation.isPending}
          onClick={() => exportMutation.mutate()}
        >
          <Download className="size-4" /> Export data
        </Button>
        <Button
          variant="destructive-soft"
          size="sm"
          disabled={erased}
          onClick={() => setOpen(true)}
        >
          <Trash2 className="size-4" />{" "}
          {erased ? "Data erased" : "Erase personal data"}
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTitle>Erase personal data</DialogTitle>
        <DialogDescription className="mt-1.5">
          This anonymises {name || "this customer"}: name, phone, email, notes,
          form answers and message text are removed. Visit counts and payment
          amounts stay. This cannot be undone.
        </DialogDescription>
        <Notice tone="danger" className="mt-4">
          Export the data first if the customer has asked for a copy.
        </Notice>
        <Field label={`Type "${target}" to confirm`} className="mt-4">
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
          />
        </Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!matches}
            loading={eraseMutation.isPending}
            onClick={() => eraseMutation.mutate()}
          >
            Erase permanently
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
