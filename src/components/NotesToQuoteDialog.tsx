import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, NotebookPen } from "lucide-react";
import { callFunction } from "@/lib/quoteDelivery";

export const MAX_NOTES_LENGTH = 2000;

export interface SuggestedLine {
  description: string;
  item_type: "labour" | "materials";
  quantity: number;
  /** null: not in the price list, the user adds their price */
  unit_price: number | null;
  line_total: number;
  needs_price: boolean;
  is_uplift?: boolean;
  uplift_percent?: number;
}

interface Props {
  onLines: (lines: SuggestedLine[]) => void;
}

/**
 * The notes go to the server once and are not kept anywhere. What comes back
 * is only suggested lines, which land in the builder for the user to check.
 */
export function NotesToQuoteDialog({ onLines }: Props) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await callFunction<{ lines: SuggestedLine[] }>(
        "notes-to-quote",
        { notes: notes.trim() },
        "Couldn't read your notes just now. Try again, or add the lines yourself."
      );
      const lines = Array.isArray(result?.lines) ? result.lines : [];
      if (lines.length === 0) {
        setError("We couldn't find any work in those notes. Add a bit more detail and try again.");
        return;
      }
      onLines(lines);
      setNotes("");
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read your notes just now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <NotebookPen className="w-4 h-4" />
          Start from my notes
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Start from my notes</DialogTitle>
          <DialogDescription>
            Type or paste what the job needs. We'll suggest lines using the prices in your price list. Anything not
            in your price list is added without a price for you to fill in.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <Label htmlFor="jobNotes" className="text-xs">Your notes</Label>
          <Textarea
            id="jobNotes"
            rows={8}
            maxLength={MAX_NOTES_LENGTH}
            placeholder="e.g. Replace 2 radiators in the lounge, half a day's labour, new thermostat"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={busy}
          />
          <p className="text-xs text-muted-foreground text-right">
            {notes.length} / {MAX_NOTES_LENGTH}
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy || notes.trim().length === 0}>
            {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {busy ? "Reading your notes" : "Suggest lines"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
