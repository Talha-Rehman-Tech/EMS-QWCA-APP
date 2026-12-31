"use client";

import { useState } from "react";
import { Mail } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/LayoutHelpers";

interface EmailRow {
  id: string;
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  category: string;
  createdAtFormatted: string;
}

const CATEGORIES = [
  "ALL",
  "LEAVE_SUBMITTED",
  "LEAVE_APPROVED",
  "LEAVE_REJECTED",
  "PAYROLL_FINALIZED",
  "REVIEW_SHARED",
];

export function OutboxClient({ emails }: { emails: EmailRow[] }) {
  const [category, setCategory] = useState("ALL");
  const filtered =
    category === "ALL" ? emails : emails.filter((e) => e.category === category);
  const [selectedId, setSelectedId] = useState<string | null>(
    emails[0]?.id ?? null
  );
  const selected =
    filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <Button
            key={c}
            size="sm"
            variant={category === c ? "primary" : "secondary"}
            onClick={() => setCategory(c)}
          >
            {c.replaceAll("_", " ")}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No simulated emails found"
          description="Submit a leave request, approve/reject leave, finalize payroll, or share a review to generate mock emails."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-2 divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {filtered.map((email) => {
              const active = selected?.id === email.id;
              return (
                <button
                  key={email.id}
                  type="button"
                  onClick={() => setSelectedId(email.id)}
                  className={`w-full p-4 text-left transition-colors cursor-pointer ${
                    active ? "bg-indigo-50" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <Badge tone="indigo">{email.category.replaceAll("_", " ")}</Badge>
                    <span className="text-[11px] text-slate-400">
                      {email.createdAtFormatted}
                    </span>
                  </div>
                  <p className="truncate text-sm font-medium text-slate-900">
                    {email.subject}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    To: {email.toName} &lt;{email.toEmail}&gt;
                  </p>
                </button>
              );
            })}
          </Card>

          <Card className="lg:col-span-3 h-fit">
            {selected ? (
              <>
                <CardHeader className="bg-slate-50/70">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Mail className="h-3.5 w-3.5 text-indigo-600" />
                      <span>{selected.createdAtFormatted}</span>
                      <Badge tone="sky">
                        {selected.category.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <h2 className="mt-1.5 text-base font-semibold text-slate-900">
                      {selected.subject}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      To: <span className="font-medium">{selected.toName}</span>{" "}
                      &lt;{selected.toEmail}&gt;
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="p-6">
                  <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">
                    {selected.body}
                  </pre>
                </CardContent>
              </>
            ) : null}
          </Card>
        </div>
      )}
    </div>
  );
}
