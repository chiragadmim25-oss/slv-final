"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { publicEnquirySchema } from "@/lib/validators/public";

export function EnquiryForm({
  propertyId,
  propertyTitle,
}: {
  propertyId?: string;
  propertyTitle?: string;
}) {
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [message, setMessage] = React.useState(
    propertyTitle ? `I am interested in ${propertyTitle}.` : "",
  );
  const [website, setWebsite] = React.useState(""); // Honeypot
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    const parsed = publicEnquirySchema.safeParse({
      name,
      phone,
      email,
      propertyId: propertyId ?? "",
      message,
      website,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your details");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not submit enquiry");
      setSuccess(true);
      setName("");
      setPhone("");
      setEmail("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit enquiry");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
      {/* Honeypot field hidden from real users */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="enquiry-website">Website</label>
        <input
          id="enquiry-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="enq-name" className="mb-1 block text-xs font-semibold text-[#1B2540]">
          Full name
        </label>
        <Input
          id="enq-name"
          required
          placeholder="Rohan Kulkarni"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="enq-phone" className="mb-1 block text-xs font-semibold text-[#1B2540]">
          Mobile number (+91)
        </label>
        <Input
          id="enq-phone"
          required
          placeholder="+919876543210"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="enq-email" className="mb-1 block text-xs font-semibold text-[#1B2540]">
          Email (optional)
        </label>
        <Input
          id="enq-email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="enq-message" className="mb-1 block text-xs font-semibold text-[#1B2540]">
          Requirement / message
        </label>
        <textarea
          id="enq-message"
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Preferred locality, budget, or site visit time..."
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
          Thank you! Our Bangalore team has received your enquiry and will reach out shortly.
        </p>
      ) : null}

      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? "Sending..." : "Request callback"}
      </Button>
    </form>
  );
}
