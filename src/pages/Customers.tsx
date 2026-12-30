import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "@/contexts/CompanyContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Mail, MapPin, Pencil, Phone, Plus, Search, Users } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

type Customer = Database["public"]["Tables"]["customers"]["Row"];

const PAGE_LIMIT = 200;

const customerSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120, "Keep the name under 120 characters"),
  email: z
    .string()
    .trim()
    .max(255)
    .refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid email"),
  phone: z.string().trim().max(40, "Keep the phone number under 40 characters"),
  address: z.string().trim().max(300, "Keep the address under 300 characters"),
});

type CustomerForm = z.infer<typeof customerSchema>;
const emptyForm: CustomerForm = { name: "", email: "", phone: "", address: "" };

// Characters that would break the search filter are dropped.
const cleanSearch = (value: string) => value.replace(/[,()%*\\]/g, " ").trim();

export default function Customers() {
  const { company } = useCompany();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const term = cleanSearch(search);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [errors, setErrors] = useState<Partial<Record<keyof CustomerForm, string>>>({});

  const { data: customers, isLoading, isError, refetch } = useQuery({
    queryKey: ["customers", company?.id, term],
    enabled: !!company,
    queryFn: async () => {
      let query = supabase
        .from("customers")
        .select("*")
        .eq("company_id", company!.id)
        .order("name")
        .order("id")
        .limit(PAGE_LIMIT);
      if (term) {
        query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data as Customer[];
    },
  });

  const save = useMutation({
    mutationFn: async (values: CustomerForm) => {
      const row = {
        name: values.name,
        email: values.email || null,
        phone: values.phone || null,
        address: values.address || null,
      };
      if (editing) {
        const { error } = await supabase.from("customers").update(row).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("customers")
          .insert({ ...row, company_id: company!.id });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      toast({ title: editing ? "Customer updated" : "Customer added" });
      setDialogOpen(false);
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't save the customer", description: err.message, variant: "destructive" });
    },
  });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setErrors({});
    setDialogOpen(true);
  };

  const openEdit = (customer: Customer) => {
    setEditing(customer);
    setForm({
      name: customer.name,
      email: customer.email ?? "",
      phone: customer.phone ?? "",
      address: customer.address ?? "",
    });
    setErrors({});
    setDialogOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = customerSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        name: fieldErrors.name?.[0],
        email: fieldErrors.email?.[0],
        phone: fieldErrors.phone?.[0],
        address: fieldErrors.address?.[0],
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

  return (
    <div className="min-h-screen">
      <header className="bg-card border-b border-border sticky top-0 z-10">
        <div className="container flex items-center justify-between h-14 max-w-3xl">
          <h1 className="font-semibold">Customers</h1>
          <Button size="sm" onClick={openAdd}>
            <Plus className="w-4 h-4 mr-1" />
            Add customer
          </Button>
        </div>
      </header>

      <main className="container py-6 max-w-3xl space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Search customers"
            placeholder="Search by name, email or phone"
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
              <p className="text-sm text-muted-foreground">We couldn't load your customers.</p>
              <Button variant="outline" onClick={() => refetch()}>Try again</Button>
            </CardContent>
          </Card>
        ) : customers && customers.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-3">
              <Users className="w-8 h-8 mx-auto text-muted-foreground" aria-hidden="true" />
              {term ? (
                <p className="text-sm text-muted-foreground">No customers match "{search}".</p>
              ) : (
                <>
                  <p className="font-medium">No customers yet</p>
                  <p className="text-sm text-muted-foreground">Add the people you quote for, so their details are ready next time.</p>
                  <Button onClick={openAdd}>
                    <Plus className="w-4 h-4 mr-1" />
                    Add customer
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <ul className="space-y-2">
              {customers?.map((customer) => (
                <li key={customer.id}>
                  <Card>
                    <CardContent className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium truncate">{customer.name}</p>
                        <div className="text-sm text-muted-foreground space-y-0.5">
                          {customer.email && (
                            <p className="flex items-center gap-1.5 min-w-0">
                              <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{customer.email}</span>
                            </p>
                          )}
                          {customer.phone && (
                            <p className="flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {customer.phone}
                            </p>
                          )}
                          {customer.address && (
                            <p className="flex items-center gap-1.5 min-w-0">
                              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{customer.address}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEdit(customer)}
                        aria-label={`Edit ${customer.name}`}
                      >
                        <Pencil className="w-4 h-4 sm:mr-1" />
                        <span className="hidden sm:inline">Edit</span>
                      </Button>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
            {customers && customers.length === PAGE_LIMIT && (
              <p className="text-xs text-muted-foreground text-center">
                Showing the first {PAGE_LIMIT}. Search to find anyone else.
              </p>
            )}
          </>
        )}
      </main>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit customer" : "Add customer"}</DialogTitle>
            <DialogDescription>Only the name is needed. Add an email to send quotes straight to them.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="customer-name">Name</Label>
              <Input
                id="customer-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                aria-invalid={!!errors.name}
              />
              {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customer-email">Email</Label>
              <Input
                id="customer-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                aria-invalid={!!errors.email}
              />
              {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customer-phone">Phone</Label>
              <Input
                id="customer-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                aria-invalid={!!errors.phone}
              />
              {errors.phone && <p className="text-sm text-destructive">{errors.phone}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customer-address">Address</Label>
              <Input
                id="customer-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                aria-invalid={!!errors.address}
              />
              {errors.address && <p className="text-sm text-destructive">{errors.address}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {editing ? "Save changes" : "Add customer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
