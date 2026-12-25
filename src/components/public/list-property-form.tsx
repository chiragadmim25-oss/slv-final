"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { publicListPropertySchema } from "@/lib/validators/public";

export function ListPropertyForm() {
  const [ownerName, setOwnerName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [listingType, setListingType] = React.useState<"sale" | "rent">("sale");
  const [propertyType, setPropertyType] = React.useState<
    "apartment" | "villa" | "house" | "plot" | "commercial"
  >("apartment");
  const [locality, setLocality] = React.useState("");
  const [bhk, setBhk] = React.useState("3");
  const [expectedPrice, setExpectedPrice] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [website, setWebsite] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    const parsed = publicListPropertySchema.safeParse({
      ownerName,
      phone,
      email,
      listingType,
      propertyType,
      locality,
      bhk: bhk ? Number(bhk) : undefined,
      expectedPrice: Number(expectedPrice),
      notes,
      website,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your property details");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/list-property", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not submit property");
      setSuccess(true);
      setOwnerName("");
      setPhone("");
      setEmail("");
      setLocality("");
      setExpectedPrice("");
      setNotes("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit property");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="list-website">Website</label>
        <input
          id="list-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="owner-name" className="mb-1 block text-xs font-semibold text-[#1B2540]">
            Owner name
          </label>
          <Input
            id="owner-name"
            required
            placeholder="Suresh Reddy"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="owner-phone" className="mb-1 block text-xs font-semibold text-[#1B2540]">
            Mobile number (+91)
          </label>
          <Input
            id="owner-phone"
            required
            placeholder="+919876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="owner-email" className="mb-1 block text-xs font-semibold text-[#1B2540]">
            Email (optional)
          </label>
          <Input
            id="owner-email"
            type="email"
            placeholder="owner@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="prop-locality" className="mb-1 block text-xs font-semibold text-[#1B2540]">
            Locality in Bangalore
          </label>
          <Input
            id="prop-locality"
            required
            placeholder="Jakkur, Yelahanka, Indiranagar..."
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1B2540]">Listing type</label>
          <Select value={listingType} onValueChange={(v) => setListingType(v as "sale" | "rent")}>
            <SelectTrigger aria-label="Listing type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sale">For sale</SelectItem>
              <SelectItem value="rent">For rent</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1B2540]">Property type</label>
          <Select
            value={propertyType}
            onValueChange={(v) =>
              setPropertyType(v as "apartment" | "villa" | "house" | "plot" | "commercial")
            }
          >
            <SelectTrigger aria-label="Property type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="apartment">Apartment</SelectItem>
              <SelectItem value="villa">Villa</SelectItem>
              <SelectItem value="house">House</SelectItem>
              <SelectItem value="plot">Plot</SelectItem>
              <SelectItem value="commercial">Commercial</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label htmlFor="prop-bhk" className="mb-1 block text-xs font-semibold text-[#1B2540]">
            BHK
          </label>
          <Input
            id="prop-bhk"
            type="number"
            min={1}
            max={10}
            value={bhk}
            onChange={(e) => setBhk(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="prop-price" className="mb-1 block text-xs font-semibold text-[#1B2540]">
            Expected price (INR)
          </label>
          <Input
            id="prop-price"
            type="number"
            required
            placeholder="8500000"
            value={expectedPrice}
            onChange={(e) => setExpectedPrice(e.target.value)}
          />
        </div>
      </div>

      <div>
        <label htmlFor="prop-notes" className="mb-1 block text-xs font-semibold text-[#1B2540]">
          Additional notes (optional)
        </label>
        <textarea
          id="prop-notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Carpet area, facing, possession status..."
          className="border-slv-glass-border-inner w-full rounded-[12px] border bg-white px-3 py-2 text-sm text-[#1B2540] outline-none focus:border-[#4A4AE0]"
        />
      </div>

      {error ? (
        <p role="alert" className="text-status-red-text text-xs font-medium">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="text-status-green-text text-xs font-semibold">
          Property details submitted! Our property manager will contact you for verification.
        </p>
      ) : null}

      <Button type="submit" disabled={submitting}>
        {submitting ? "Submitting..." : "Submit property"}
      </Button>
    </form>
  );
}
