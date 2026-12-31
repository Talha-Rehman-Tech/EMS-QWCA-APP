"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Share2, Star, Trash2, EyeOff } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/Badge";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/LayoutHelpers";
import { REVIEW_CRITERIA } from "@/lib/constants";
import { safeJsonParse } from "@/lib/format";

interface EmployeeOpt {
  id: string;
  employeeCode: string;
  name: string;
  department: string;
}

interface ReviewRow {
  id: string;
  employeeName: string;
  employeeCode: string;
  reviewerName: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  overallRating: number;
  criteriaScoresJson: string;
  comments: string;
  nextPeriodGoals: string;
  onTimeRate: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  incompleteDays: number;
  overtimeHours: number;
  status: string;
}

export function AdminReviewsClient({
  initialReviews,
  employees,
  defaultStart,
  defaultEnd,
  defaultLabel,
}: {
  initialReviews: ReviewRow[];
  employees: EmployeeOpt[];
  defaultStart: string;
  defaultEnd: string;
  defaultLabel: string;
}) {
  const router = useRouter();
  const [reviews, setReviews] = useState(initialReviews);
  const [modalOpen, setModalOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const [periodLabel, setPeriodLabel] = useState(defaultLabel);
  const [periodStart, setPeriodStart] = useState(defaultStart);
  const [periodEnd, setPeriodEnd] = useState(defaultEnd);
  const [overallRating, setOverallRating] = useState(4);
  const [criteriaScores, setCriteriaScores] = useState<Record<string, number>>({
    quality: 4,
    punctuality: 4,
    teamwork: 4,
    communication: 4,
    initiative: 4,
  });
  const [comments, setComments] = useState("");
  const [nextPeriodGoals, setNextPeriodGoals] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "SHARED">("DRAFT");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          periodLabel,
          periodStart,
          periodEnd,
          overallRating: Number(overallRating),
          criteriaScores,
          comments,
          nextPeriodGoals,
          status,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not create review.");
        return;
      }
      const r = data.review;
      setReviews((prev) => [
        {
          id: r.id,
          employeeName: r.employee.name,
          employeeCode: r.employee.employeeCode,
          reviewerName: r.reviewer.name,
          periodLabel: r.periodLabel,
          periodStart: r.periodStart,
          periodEnd: r.periodEnd,
          overallRating: r.overallRating,
          criteriaScoresJson: r.criteriaScoresJson,
          comments: r.comments,
          nextPeriodGoals: r.nextPeriodGoals,
          onTimeRate: r.onTimeRate,
          presentDays: r.presentDays,
          lateDays: r.lateDays,
          absentDays: r.absentDays,
          incompleteDays: r.incompleteDays,
          overtimeHours: r.overtimeHours,
          status: r.status,
        },
        ...prev,
      ]);
      setModalOpen(false);
      setComments("");
      setNextPeriodGoals("");
      setBanner({
        type: "success",
        text: `Performance review created (${status})${
          status === "SHARED" ? " and simulated email sent to employee." : "."
        }`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(review: ReviewRow) {
    const nextStatus = review.status === "SHARED" ? "DRAFT" : "SHARED";
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/reviews/${review.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Could not update review." });
        return;
      }
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, status: nextStatus } : r))
      );
      setBanner({
        type: "success",
        text:
          nextStatus === "SHARED"
            ? `Shared ${review.periodLabel} with ${review.employeeName}. Simulated email sent.`
            : `Moved ${review.periodLabel} back to Draft (hidden from employee).`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(review: ReviewRow) {
    setBusy(true);
    try {
      const res = await fetch(`/api/reviews/${review.id}`, { method: "DELETE" });
      if (res.ok) {
        setReviews((prev) => prev.filter((r) => r.id !== review.id));
        setBanner({ type: "success", text: `Deleted review for ${review.employeeName}.` });
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Performance Review
        </Button>
      </div>

      {banner ? (
        <div
          className={`rounded-lg border px-4 py-2.5 text-sm ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {banner.text}
        </div>
      ) : null}

      {reviews.length === 0 ? (
        <EmptyState
          title="No reviews created yet"
          description="Create a periodic review to attach ratings, goals, and live attendance stats."
        />
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => {
            const criteria = safeJsonParse<Record<string, number>>(
              r.criteriaScoresJson,
              {}
            );
            return (
              <Card key={r.id}>
                <CardHeader>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">
                        {r.employeeName} ({r.employeeCode}) — {r.periodLabel}
                      </h2>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {r.periodStart} to {r.periodEnd} · Reviewer: {r.reviewerName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      {r.overallRating}/5
                    </span>
                    <Button
                      size="sm"
                      variant={r.status === "SHARED" ? "secondary" : "primary"}
                      disabled={busy}
                      onClick={() => toggleStatus(r)}
                    >
                      {r.status === "SHARED" ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" /> Unshare (Draft)
                        </>
                      ) : (
                        <>
                          <Share2 className="h-3.5 w-3.5" /> Share with Employee
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleDelete(r)}
                      aria-label="Delete review"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-5 lg:grid-cols-3 text-sm">
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Criteria
                    </p>
                    <div className="space-y-1.5 text-xs">
                      {REVIEW_CRITERIA.map((c) => (
                        <div key={c.key} className="flex justify-between">
                          <span className="text-slate-600">{c.label}</span>
                          <span className="font-semibold tabular-nums">
                            {criteria[c.key] ?? 0}/5
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2 text-xs">
                    <p className="font-semibold uppercase tracking-wider text-slate-500">
                      Feedback &amp; Goals
                    </p>
                    <p className="whitespace-pre-line text-slate-700">{r.comments}</p>
                    <p className="whitespace-pre-line rounded-md bg-slate-50 p-2.5 text-slate-700">
                      {r.nextPeriodGoals}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 text-xs space-y-1.5">
                    <p className="font-semibold uppercase tracking-wider text-slate-500">
                      Attendance Summary
                    </p>
                    <div className="flex justify-between">
                      <span>On-Time Rate</span>
                      <span className="font-semibold text-emerald-700">{r.onTimeRate}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Present / Late</span>
                      <span className="tabular-nums">
                        {r.presentDays} / {r.lateDays}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Absent / Incomplete</span>
                      <span className="tabular-nums text-rose-700">
                        {r.absentDays} / {r.incompleteDays}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Overtime</span>
                      <span className="font-semibold text-indigo-700">
                        {r.overtimeHours}h
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Performance Review"
        description="Attendance stats (on-time rate, absences, OT hours) are computed automatically on the server."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {formError}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="revEmployee">Employee</Label>
              <Select
                id="revEmployee"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                required
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employeeCode})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="revLabel">Period Label</Label>
              <Input
                id="revLabel"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                placeholder="e.g. Q4 2026 Review"
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="periodStart">Period Start</Label>
              <Input
                id="periodStart"
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="periodEnd">Period End</Label>
              <Input
                id="periodEnd"
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="overallRating">Overall Rating (1–5)</Label>
              <Select
                id="overallRating"
                value={overallRating}
                onChange={(e) => setOverallRating(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} / 5
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <Label>Criteria Scores (1–5)</Label>
            <div className="grid gap-2.5 sm:grid-cols-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              {REVIEW_CRITERIA.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700">{c.label}</span>
                  <Select
                    value={criteriaScores[c.key] ?? 4}
                    onChange={(e) =>
                      setCriteriaScores((prev) => ({
                        ...prev,
                        [c.key]: Number(e.target.value),
                      }))
                    }
                    className="w-20 py-1"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </Select>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="revComments">Comments &amp; Feedback</Label>
            <Textarea
              id="revComments"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Key strengths and areas to improve..."
              required
            />
          </div>

          <div>
            <Label htmlFor="revGoals">Next-Period Goals</Label>
            <Textarea
              id="revGoals"
              value={nextPeriodGoals}
              onChange={(e) => setNextPeriodGoals(e.target.value)}
              placeholder="1. ...\n2. ..."
              required
            />
          </div>

          <div>
            <Label htmlFor="revStatus">Visibility</Label>
            <Select
              id="revStatus"
              value={status}
              onChange={(e) => setStatus(e.target.value as "DRAFT" | "SHARED")}
            >
              <option value="DRAFT">Draft (only Admins can see)</option>
              <option value="SHARED">Share immediately with Employee (sends simulated email)</option>
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving..." : "Save Review"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
