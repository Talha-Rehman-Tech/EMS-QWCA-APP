"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Input, Label, Select } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { ROLES, ROLE_LABELS, type UserRole } from "@/lib/constants";

interface ManagedUser {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  jobTitle: string;
  joinedDate: string;
  isActive: boolean;
}

export function AdminUsersClient({
  initialUsers,
  currentUserId,
  todayLocalDate,
}: {
  initialUsers: ManagedUser[];
  currentUserId: string;
  todayLocalDate: string;
}) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employeeCode: `EMP-00${initialUsers.length + 1}`,
    name: "",
    email: "",
    password: "Password123!",
    role: "EMPLOYEE" as UserRole,
    department: "Operations",
    jobTitle: "Team Member",
    joinedDate: todayLocalDate,
  });
  const [formError, setFormError] = useState<string | null>(null);

  async function updateUser(
    id: string,
    payload: { role?: UserRole; isActive?: boolean }
  ) {
    setBusyId(id);
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Update failed." });
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === id ? data.user : u)));
      setBanner({
        type: "success",
        text: `Updated ${data.user.name} (${ROLE_LABELS[data.user.role as UserRole]}, ${
          data.user.isActive ? "Active" : "Inactive"
        }). Logged to Audit Logs.`,
      });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete(e: React.FormEvent) {
    e.preventDefault();
    if (!deleteTarget) return;
    if (confirmEmail.trim().toLowerCase() !== deleteTarget.email.toLowerCase()) {
      setDeleteError("Email does not match.");
      return;
    }
    setDeleteError(null);
    setBusyId(deleteTarget.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/users/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || "Could not delete user.");
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      setBanner({
        type: "success",
        text: `Permanently removed ${deleteTarget.name} and their linked records.`,
      });
      setDeleteTarget(null);
      setConfirmEmail("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setBusyId("create");
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not create user.");
        return;
      }
      setUsers((prev) => [...prev, data.user]);
      setModalOpen(false);
      setBanner({
        type: "success",
        text: `Created account for ${data.user.name} (${data.user.email}).`,
      });
      setForm({
        employeeCode: `EMP-${String(users.length + 2).padStart(3, "0")}`,
        name: "",
        email: "",
        password: "Password123!",
        role: "EMPLOYEE",
        department: "Operations",
        jobTitle: "Team Member",
        joinedDate: todayLocalDate,
      });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setModalOpen(true)}>
          <UserPlus className="h-4 w-4" />
          Add Employee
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

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Department / Title</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Account</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">
                        {u.name}{" "}
                        {isSelf ? (
                          <Badge tone="indigo" className="ml-1">
                            You
                          </Badge>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500">
                        {u.employeeCode} · {u.email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="font-medium">{u.jobTitle}</p>
                      <p className="text-slate-500">{u.department}</p>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                      {u.joinedDate}
                    </td>
                    <td className="px-4 py-3">
                      {isSelf ? (
                        <StatusBadge status={u.role} />
                      ) : (
                        <Select
                          value={u.role}
                          disabled={busyId === u.id}
                          onChange={(e) =>
                            updateUser(u.id, { role: e.target.value as UserRole })
                          }
                          className="w-36 py-1.5 text-xs"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </Select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={u.isActive ? "emerald" : "rose"}>
                        {u.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {isSelf ? (
                        <span className="text-xs text-slate-400">Protected</span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={u.isActive ? "secondary" : "success"}
                            disabled={busyId === u.id}
                            onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                          >
                            {u.isActive ? "Deactivate" : "Reactivate"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busyId === u.id}
                            onClick={() => {
                              setDeleteTarget(u);
                              setConfirmEmail("");
                              setDeleteError(null);
                            }}
                            aria-label={`Delete ${u.name}`}
                            title="Permanently delete user"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add New Employee"
        description="Account uses local bcrypt password hashing (zero external auth SaaS)."
      >
        <form onSubmit={handleCreateUser} className="space-y-3.5">
          {formError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {formError}
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="code">Employee Code</Label>
              <Input
                id="code"
                value={form.employeeCode}
                onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="role">Role</Label>
              <Select
                id="role"
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as UserRole })
                }
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="name">Full Name</Label>
            <Input
              id="name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="password">Temporary Password (min 8 chars)</Label>
            <Input
              id="password"
              type="text"
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="dept">Department</Label>
              <Input
                id="dept"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="title">Job Title</Label>
              <Input
                id="title"
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busyId === "create"}>
              {busyId === "create" ? "Creating..." : "Create Account"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Permanently Delete User"
        description={
          deleteTarget
            ? `Deletes ${deleteTarget.name} plus their attendance, leaves, salary, payroll items, and reviews to free DB space. Audit logs remain intact.`
            : undefined
        }
      >
        <form onSubmit={handleConfirmDelete} className="space-y-4">
          {deleteError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {deleteError}
            </div>
          ) : null}
          <div>
            <Label htmlFor="confirmDeleteEmail">
              Type <span className="font-mono text-slate-900">{deleteTarget?.email}</span> to confirm
            </Label>
            <Input
              id="confirmDeleteEmail"
              type="email"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={deleteTarget?.email}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={busyId === deleteTarget?.id}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {busyId === deleteTarget?.id ? "Deleting..." : "Delete Permanently"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
