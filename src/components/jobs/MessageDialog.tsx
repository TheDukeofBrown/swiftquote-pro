import { useEffect, useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { whatsAppNumber, whatsAppUrl } from "@/lib/jobs";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  message: string;
  phone: string | null;
  /** Saves a number typed here, so it's there next time. */
  onPhone?: (phone: string) => void;
  /** Asked after WhatsApp opens or the message is copied. Nothing is recorded without a yes. */
  confirm?: { label: string; onConfirm: () => void };
}

/** An editable message the user sends themselves. The app never sends it. */
export function MessageDialog({ open, onOpenChange, title, message, phone, onPhone, confirm }: Props) {
  const { toast } = useToast();
  const [text, setText] = useState(message);
  const [number, setNumber] = useState(phone ?? "");
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (!open) return;
    setText(message);
    setNumber(phone ?? "");
    setOpened(false);
    // Only when it opens: a background refresh mustn't undo what's been typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const badNumber = number.trim() !== "" && !whatsAppNumber(number);
  const used = () => {
    setOpened(true);
    if (number.trim() && !badNumber && number.trim() !== (phone ?? "")) onPhone?.(number.trim());
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Message copied" });
      used();
    } catch {
      toast({ title: "Couldn't copy", description: "Select the message and copy it by hand.", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Change anything you like. You press send in WhatsApp.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="message-phone">Customer's mobile (optional)</Label>
            <Input
              id="message-phone"
              type="tel"
              value={number}
              maxLength={40}
              onChange={(e) => setNumber(e.target.value)}
              aria-invalid={badNumber}
              aria-describedby="message-phone-help"
            />
            <p id="message-phone-help" className={badNumber ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
              {badNumber ? "That doesn't look like a UK number." : "Leave it empty to pick them in WhatsApp."}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="message-text">Message</Label>
            <Textarea id="message-text" rows={7} value={text} onChange={(e) => setText(e.target.value)} className="text-base" />
          </div>
          <div className="flex flex-wrap gap-2">
            {badNumber || !text.trim() ? (
              <Button className="flex-1" size="lg" disabled>
                <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                Open WhatsApp
              </Button>
            ) : (
              <Button asChild className="flex-1" size="lg">
                <a href={whatsAppUrl(text, number)} target="_blank" rel="noopener noreferrer" onClick={used}>
                  <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                  Open WhatsApp
                </a>
              </Button>
            )}
            <Button variant="outline" size="lg" onClick={copy} disabled={!text.trim()}>
              <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
              Copy
            </Button>
          </div>
          {opened && confirm && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/60 p-3">
              <p className="font-medium">Did you send it?</p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => onOpenChange(false)}>Not yet</Button>
                <Button
                  onClick={() => {
                    confirm.onConfirm();
                    onOpenChange(false);
                  }}
                >
                  {confirm.label}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
