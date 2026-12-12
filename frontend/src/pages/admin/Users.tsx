import { Plus, Search, Users as UsersIcon } from "lucide-react";
import { useDeferredValue, useState, type FormEvent } from "react";
import { Modal } from "../../components/Modal";
import { useToast } from "../../components/toast";
import { Alert, Avatar, Badge, Button, Card, EmptyState, ErrorState, Field, Input, PageHeader, Select, Skeleton } from "../../components/ui";
import { cx } from "../../lib/cx";
import { useMe } from "../../lib/auth";
import { fmt } from "../../lib/format";
import { useAdminUsers, useCreateUser, useResetFace, useUpdateUser } from "../../lib/queries";
import type { Role, User } from "../../lib/types";

const PAGE = 25;

function NewUser({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateUser();
  const toast = useToast();
  const [form, setForm] = useState({ full_name: "", email: "", role: "teacher" as Role, roll_no: "", password: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      { ...form, email: form.email.trim(), roll_no: form.roll_no || null },
      { onSuccess: (u) => (toast(`Created ${u.full_name}`), onClose()) },
    );
  };

  return (
    <Modal open={open} onClose={onClose} title="Add a person" description="Share the temporary password with them. They can change it in Settings.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        {create.isError && <Alert>{create.error.message}</Alert>}
        <Field label="Full name">{(id) => <Input id={id} required value={form.full_name} onChange={set("full_name")} />}</Field>
        <Field label="Email">{(id) => <Input id={id} type="email" required value={form.email} onChange={set("email")} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Role">
            {(id) => (
              <Select id={id} value={form.role} onChange={set("role")}>
                <option value="teacher">Teacher</option>
                <option value="student">Student</option>
                <option value="admin">Admin</option>
              </Select>
            )}
          </Field>
          <Field label="Roll number">{(id) => <Input id={id} value={form.roll_no} onChange={set("roll_no")} disabled={form.role !== "student"} />}</Field>
        </div>
        <Field label="Temporary password" hint="At least 8 characters">
          {(id) => <Input id={id} required minLength={8} value={form.password} onChange={set("password")} />}
        </Field>
        <div className="mt-1 flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Add person
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function UserRow({ user, self }: { user: User; self: boolean }) {
  const update = useUpdateUser();
  const resetFace = useResetFace();
  const toast = useToast();
  const fail = (e: Error) => toast(e.message, "error");

  return (
    <tr className={cx("transition-colors duration-150 hover:bg-raised", !user.is_active && "opacity-60")}>
      <td className="px-5 py-2.5">
        <div className="flex items-center gap-3">
          <Avatar name={user.full_name} />
          <div className="min-w-0">
            <p className="truncate text-fg">
              {user.full_name}
              {self && <span className="ml-2 text-[13px] text-fg-3">you</span>}
            </p>
            <p className="truncate text-xs text-fg-3">{user.email}</p>
          </div>
        </div>
      </td>
      <td className="px-5 py-2.5">
        {self ? (
          <span className="text-fg-2 capitalize">{user.role}</span>
        ) : (
          <Select
            aria-label={`Role for ${user.full_name}`}
            value={user.role}
            className="h-8 w-28 text-[13px]"
            disabled={update.isPending}
            onChange={(e) =>
              update.mutate(
                { id: user.id, role: e.target.value as Role },
                { onSuccess: (u) => toast(`${u.full_name} is now ${u.role === "admin" ? "an" : "a"} ${u.role}`), onError: fail },
              )
            }
          >
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
            <option value="admin">Admin</option>
          </Select>
        )}
      </td>
      <td className="hidden px-5 py-2.5 font-mono text-[13px] text-fg-2 md:table-cell">{user.roll_no ?? ""}</td>
      <td className="hidden px-5 py-2.5 text-[13px] text-fg-3 lg:table-cell">{fmt.date(user.created_at)}</td>
      <td className="px-5 py-2.5">{user.is_active ? null : <Badge tone="warn">Disabled</Badge>}</td>
      <td className="px-5 py-2.5 text-right whitespace-nowrap">
        {!self && (
          <>
            {user.role === "student" && user.has_face && (
              <Button
                variant="ghost"
                size="sm"
                loading={resetFace.isPending}
                onClick={() => {
                  if (confirm(`Reset ${user.full_name}'s registered face? They'll register again before their next check-in.`)) {
                    resetFace.mutate(user.id, { onSuccess: () => toast("Face reset"), onError: fail });
                  }
                }}
              >
                Reset face
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                update.mutate(
                  { id: user.id, is_active: !user.is_active },
                  { onSuccess: (u) => toast(u.is_active ? "Account enabled" : "Account disabled"), onError: fail },
                )
              }
            >
              {user.is_active ? "Disable" : "Enable"}
            </Button>
          </>
        )}
      </td>
    </tr>
  );
}

export default function AdminUsers() {
  const me = useMe();
  const [q, setQ] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [offset, setOffset] = useState(0);
  const [creating, setCreating] = useState(false);
  const query = useDeferredValue(q.trim());
  const users = useAdminUsers({ q: query, role, offset });
  const total = users.data?.total ?? 0;

  return (
    <>
      <PageHeader
        title="People"
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            Add person
          </Button>
        }
      />
      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" strokeWidth={1.5} />
            <Input
              value={q}
              onChange={(e) => (setQ(e.target.value), setOffset(0))}
              placeholder="Search"
              aria-label="Search by name or email"
              className="pl-9"
            />
          </div>
          <Select value={role} onChange={(e) => (setRole(e.target.value as Role | ""), setOffset(0))} aria-label="Filter by role" className="sm:w-40">
            <option value="">Everyone</option>
            <option value="student">Students</option>
            <option value="teacher">Teachers</option>
            <option value="admin">Admins</option>
          </Select>
        </div>

        {users.isPending ? (
          <div className="flex flex-col gap-2 p-5">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : users.isError ? (
          <ErrorState error={users.error} retry={users.refetch} />
        ) : users.data.items.length === 0 ? (
          <EmptyState icon={<UsersIcon />} title="Nobody matches">
            Try a different name, or clear the role filter.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[13px] text-fg-3">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-normal">Name</th>
                  <th className="px-5 py-2.5 font-normal">Role</th>
                  <th className="hidden px-5 py-2.5 font-normal md:table-cell">Roll no</th>
                  <th className="hidden px-5 py-2.5 font-normal lg:table-cell">Joined</th>
                  <th className="px-5 py-2.5 font-normal">
                    <span className="sr-only">Status</span>
                  </th>
                  <th className="px-5 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className={cx("divide-y divide-line", users.isPlaceholderData && "opacity-60")}>
                {users.data.items.map((u) => (
                  <UserRow key={u.id} user={u} self={u.id === me.id} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {total > PAGE && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[13px] text-fg-2">
            <span className="tnum">
              {offset + 1}–{Math.min(offset + PAGE, total)} of {total}
            </span>
            <div className="flex gap-2">
              <Button size="sm" disabled={offset === 0} onClick={() => setOffset(offset - PAGE)}>
                Previous
              </Button>
              <Button size="sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
      {creating && <NewUser open onClose={() => setCreating(false)} />}
    </>
  );
}
