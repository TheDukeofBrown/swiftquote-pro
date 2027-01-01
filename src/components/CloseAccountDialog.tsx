import { useState, type FormEvent, type ReactNode } from "react";
import { callFunction } from "@/lib/quoteDelivery";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";

const plainName = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  businessName: string;
  /** Set when the super admin is closing someone else's account. */
  companyId?: string;
  onClosed: () => void;
  children: ReactNode;
}

/** The last step before an account is deleted. The server checks everything again. */
export function CloseAccountDialog({ open, onOpenChange, businessName, companyId, onClosed, children }: Props) {
  const [typed, setTyped] = useState("");
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (next: boolean) => {
    if (closing) return;
    setTyped("");
    setError(null);
    onOpenChange(next);
  };
  const close = async (e: FormEvent) => {
    e.preventDefault();
    setClosing(true);
    setError(null);
    try {
      await callFunction(
        "close-account",
        { confirm: typed, ...(companyId ? { companyId } : {}) },
        "We couldn't reach the server, so we can't tell if the account was closed. Refresh the page to check."
      );
      onClosed();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setClosing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={close} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Close {businessName}?</DialogTitle>
            <DialogDescription>This can't be undone.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm">{children}</div>
          <div className="space-y-2">
            <Label htmlFor="close-name">
              Type <strong>{businessName}</strong> to confirm
            </Label>
            <Input id="close-name" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" disabled={closing} />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => change(false)} disabled={closing}>
              Keep the account
            </Button>
            <Button type="submit" variant="destructive" disabled={closing || plainName(typed) !== plainName(businessName)}>
              {closing && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Close and delete
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
