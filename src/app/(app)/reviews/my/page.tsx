import { Star } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { REVIEW_CRITERIA } from "@/lib/constants";
import { safeJsonParse } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";

export default async function MyReviewsPage() {
  const user = await requirePageUser();

  // Only show SHARED reviews to employees (drafts remain private to Admins)
  const reviews = await prisma.performanceReview.findMany({
    where: { employeeId: user.id, status: "SHARED" },
    include: { reviewer: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-5">
      <ModuleTabs module="reviews" user={user} />
      <PageHeader
        title="My Reviews"
        description="Shared performance evaluations and attendance snapshots"
      />

      {reviews.length === 0 ? (
        <EmptyState
          title="No shared reviews yet"
          description="Draft reviews remain hidden until an Admin shares them with you."
        />
      ) : (
        <div className="space-y-5">
          {reviews.map((r) => {
            const criteria = safeJsonParse<Record<string, number>>(
              r.criteriaScoresJson,
              {}
            );
            return (
              <Card key={r.id}>
                <CardHeader>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">
                        {r.periodLabel}
                      </h2>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {r.periodStart} to {r.periodEnd} · Reviewed by {r.reviewer.name}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg bg-amber-50 px-3 py-1.5 ring-1 ring-amber-200">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-4 w-4 ${
                          i < r.overallRating
                            ? "fill-amber-400 text-amber-500"
                            : "text-slate-300"
                        }`}
                      />
                    ))}
                    <span className="ml-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                      {r.overallRating}/5
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-6 lg:grid-cols-3">
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Criteria Scores
                    </p>
                    {REVIEW_CRITERIA.map((c) => {
                      const val = criteria[c.key] ?? 0;
                      return (
                        <div key={c.key}>
                          <div className="mb-1 flex justify-between text-xs">
                            <span className="text-slate-700">{c.label}</span>
                            <span className="font-semibold tabular-nums text-slate-900">
                              {val}/5
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100">
                            <div
                              className="h-2 rounded-full bg-indigo-500"
                              style={{ width: `${(val / 5) * 100}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Reviewer Feedback
                      </p>
                      <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700">
                        {r.comments}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Next-Period Goals
                      </p>
                      <p className="mt-1.5 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                        {r.nextPeriodGoals}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Attendance Snapshot
                    </p>
                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <dt className="text-slate-600">On-Time Rate</dt>
                        <dd className="font-semibold text-emerald-700 tabular-nums">
                          {r.onTimeRate}%
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-600">Days Present</dt>
                        <dd className="font-medium tabular-nums">{r.presentDays}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-600">Late Days</dt>
                        <dd className="font-medium text-amber-700 tabular-nums">
                          {r.lateDays}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-600">Incomplete</dt>
                        <dd className="font-medium text-orange-700 tabular-nums">
                          {r.incompleteDays}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-600">Absences</dt>
                        <dd className="font-medium text-rose-700 tabular-nums">
                          {r.absentDays}
                        </dd>
                      </div>
                      <div className="flex justify-between border-t border-slate-200 pt-2">
                        <dt className="text-slate-600">Overtime Hours</dt>
                        <dd className="font-semibold text-indigo-700 tabular-nums">
                          {r.overtimeHours}h
                        </dd>
                      </div>
                    </dl>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
