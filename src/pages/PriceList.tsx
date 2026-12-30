import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/contexts/CompanyContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Pencil, Plus, Search, Tag } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

type PriceItem = Database["public"]["Tables"]["price_items"]["Row"];
type PriceItemType = Database["public"]["Enums"]["price_item_type"];
type PriceItemUnit = Database["public"]["Enums"]["price_item_unit"];

const PAGE_LIMIT = 300;

const typeLabels: Record<PriceItemType, string> = {
  labour: "Labour",
  material: "Material",
  service: "Service",
  uplift: "Uplift %",
};

const unitLabels: Record<PriceItemUnit, string> = {
  each: "Fixed / each",
  hour: "Per hour",
  day: "Per day",
  metre: "Per sqm",
  percent: "Percentage",
};

const unitSuffix: Record<PriceItemUnit, string> = {
  each: "",
  hour: " / hour",
  day: " / day",
  metre: " / sqm",
  percent: "",
};

const priceItemSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120, "Keep the name under 120 characters"),
  description: z.string().trim().max(300, "Keep the description under 300 characters"),
  type: z.enum(["labour", "material", "service", "uplift"]),
  unit: z.enum(["each", "hour", "day", "metre", "percent"]),
  price: z
    .string()
    .trim()
    .min(1, "Enter a price")
    .refine((v) => Number.isFinite(Number(v)) && Number(v) >= 0, "Enter a number, 0 or more")
    .refine((v) => Number(v) <= 1_000_000, "That's too high"),
});

type PriceForm = z.infer<typeof priceItemSchema>;
const emptyForm: PriceForm = { name: "", description: "", type: "labour", unit: "each", price: "" };

const cleanSearch = (value: string) => value.replace(/[,()%*\\]/g, " ").trim();

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(amount);

const formatPrice = (item: PriceItem) =>
  item.type === "uplift" || item.unit === "percent"
    ? `${Number(item.unit_price)}%`
    : `${formatCurrency(Number(item.unit_price))}${unitSuffix[item.unit]}`;

export default function PriceList() {
  const { company } = useCompany();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const term = cleanSearch(search);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PriceItem | null>(null);
  const [form, setForm] = useState<PriceForm>(emptyForm);
  const [errors, setErrors] = useState<Partial<Record<keyof PriceForm, string>>>({});

  const { data: items, isLoading, isError, refetch } = useQuery({
    queryKey: ["price-items", company?.id, term],
    enabled: !!company,
    queryFn: async () => {
      let query = supabase
        .from("price_items")
        .select("*")
        .eq("company_id", company!.id)
        .order("sort_order")
        .order("id")
        .limit(PAGE_LIMIT);
      if (term) {
        query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%`);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data as PriceItem[];
    },
  });

  const save = useMutation({
    mutationFn: async (values: PriceForm) => {
      const row = {
        name: values.name,
        description: values.description || null,
        type: values.type,
        unit: values.type === "uplift" ? ("percent" as PriceItemUnit) : values.unit,
        unit_price: Number(values.price),
      };
      if (editing) {
        const { error } = await supabase.from("price_items").update(row).eq("id", editing.id);
        if (error) throw error;
      } else {
        // New prices go to the end of the list.
        const { count, error: countError } = await supabase
          .from("price_items")
          .select("id", { count: "exact", head: true })
          .eq("company_id", company!.id);
        if (countError) throw countError;
        const { error } = await supabase
          .from("price_items")
          .insert({ ...row, company_id: company!.id, sort_order: count ?? 0 });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["price-items"] });
      toast({ title: editing ? "Price updated" : "Price added" });
      setDialogOpen(false);
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't save the price", description: err.message, variant: "destructive" });
    },
  });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setErrors({});
    setDialogOpen(true);
  };

  const openEdit = (item: PriceItem) => {
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description ?? "",
      type: item.type,
      unit: item.unit,
      price: String(item.unit_price),
    });
    setErrors({});
    setDialogOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = priceItemSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        name: fieldErrors.name?.[0],
        description: fieldErrors.description?.[0],
        price: fieldErrors.price?.[0],
      });
      return;
    }
    setErrors({});
    save.mutate(parsed.data);
  };

  const onSearch = (value: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set("q", value);
        else next.delete("q");
        return next;
      },
      { replace: true }
    );
  };

  const isUplift = form.type === "uplift";

  return (
    <div className="min-h-screen">
      <header className="bg-card border-b border-border sticky top-0 z-10">
        <div className="container flex items-center justify-between h-14 max-w-3xl">
          <h1 className="font-semibold">Price list</h1>
          <Button size="sm" onClick={openAdd}>
            <Plus className="w-4 h-4 mr-1" />
            Add price
          </Button>
        </div>
      </header>

      <main className="container py-6 max-w-3xl space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Search prices"
            placeholder="Search your prices"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="pl-9 bg-card"
          />
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : isError ? (
          <Card>
            <CardContent className="py-10 text-center space-y-3">
              <p className="text-sm text-muted-foreground">We couldn't load your prices.</p>
              <Button variant="outline" onClick={() => refetch()}>Try again</Button>
            </CardContent>
          </Card>
        ) : items && items.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <Tag className="w-8 h-8 mx-auto text-muted-foreground" aria-hidden="true" />
              {term ? (
                <p className="text-sm text-muted-foreground">No prices match "{search}".</p>
              ) : (
                <>
                  <p className="font-medium">No prices yet</p>
                  <p className="text-sm text-muted-foreground">Save the jobs and materials you quote most, then tap them into a quote.</p>
                  <Button onClick={openAdd}>
                    <Plus className="w-4 h-4 mr-1" />
                    Add price
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <ul className="space-y-2">
              {items?.map((item) => (
                <li key={item.id}>
                  <Card>
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="font-medium truncate">{item.name}</p>
                          <Badge variant="outline" className="shrink-0 font-normal">
                            {typeLabels[item.type]}
                          </Badge>
                        </div>
                        {item.description && (
                          <p className="text-sm text-muted-foreground truncate">{item.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-semibold tabular-nums whitespace-nowrap">{formatPrice(item)}</span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(item)}
                          aria-label={`Edit ${item.name}`}
                        >
                          <Pencil className="w-4 h-4 sm:mr-1" />
                          <span className="hidden sm:inline">Edit</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
            {items && items.length === PAGE_LIMIT && (
              <p className="text-xs text-muted-foreground text-center">
                Showing the first {PAGE_LIMIT}. Search to find anything else.
              </p>
            )}
          </>
        )}
      </main>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit price" : "Add price"}</DialogTitle>
            <DialogDescription>Saved prices can be tapped straight into a quote.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="price-name">Name</Label>
              <Input
                id="price-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                aria-invalid={!!errors.name}
              />
              {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="price-description">Description</Label>
              <Input
                id="price-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                aria-invalid={!!errors.description}
              />
              {errors.description && <p className="text-sm text-destructive">{errors.description}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="price-type">Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(value) => setForm({ ...form, type: value as PriceItemType })}
                >
                  <SelectTrigger id="price-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(typeLabels) as PriceItemType[]).map((type) => (
                      <SelectItem key={type} value={type}>
                        {typeLabels[type]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="price-unit">Charged</Label>
                <Select
                  value={isUplift ? "percent" : form.unit}
                  onValueChange={(value) => setForm({ ...form, unit: value as PriceItemUnit })}
                  disabled={isUplift}
                >
                  <SelectTrigger id="price-unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(unitLabels) as PriceItemUnit[])
                      .filter((unit) => isUplift || unit !== "percent")
                      .map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {unitLabels[unit]}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="price-amount">{isUplift ? "Percentage (%)" : "Price (£)"}</Label>
              <Input
                id="price-amount"
                inputMode="decimal"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                aria-invalid={!!errors.price}
              />
              {errors.price && <p className="text-sm text-destructive">{errors.price}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {editing ? "Save changes" : "Add price"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
