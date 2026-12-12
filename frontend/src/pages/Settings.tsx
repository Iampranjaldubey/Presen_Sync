import { ScanFace } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useToast } from "../components/toast";
import { Alert, Button, ButtonLink, Card, CardHeader, Field, Input, PageHeader } from "../components/ui";
import { useAuth, useMe } from "../lib/auth";
import { useChangePassword, useUpdateMe } from "../lib/queries";

function Profile() {
  const me = useMe();
  const update = useUpdateMe();
  const toast = useToast();
  const [name, setName] = useState(me.full_name);
  const [roll, setRoll] = useState(me.roll_no ?? "");
  const dirty = name.trim() !== me.full_name || (roll.trim() || null) !== me.roll_no;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate({ full_name: name.trim(), roll_no: roll.trim() || null }, { onSuccess: () => toast("Profile saved") });
  };

  return (
    <Card>
      <CardHeader title="Profile" meta={me.email} />
      <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-5">
        {update.isError && <Alert>{update.error.message}</Alert>}
        <Field label="Full name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        {me.role === "student" && (
          <Field label="Roll number">{(id) => <Input id={id} value={roll} onChange={(e) => setRoll(e.target.value)} />}</Field>
        )}
        <div>
          <Button type="submit" variant="primary" loading={update.isPending} disabled={!dirty || name.trim().length < 2}>
            Save
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Password() {
  const change = useChangePassword();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    change.mutate(
      { current_password: current, new_password: next },
      {
        onSuccess: async () => {
          toast("Password changed. Sign in again.");
          await logout();
          navigate("/login", { replace: true });
        },
      },
    );
  };

  return (
    <Card>
      <CardHeader title="Password" meta="Changing it signs you out on every device" />
      <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-5">
        {change.isError && <Alert>{change.error.message}</Alert>}
        <Field label="Current password">
          {(id) => <Input id={id} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}
        </Field>
        <Field label="New password" hint="At least 8 characters">
          {(id) => <Input id={id} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}
        </Field>
        <div>
          <Button type="submit" loading={change.isPending} disabled={!current || next.length < 8}>
            Change password
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function Settings() {
  const me = useMe();
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-3xl gap-6">
        <Profile />
        {me.role === "student" && (
          <Card className="flex items-center gap-4 px-5 py-4">
            <ScanFace className="size-5 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden />
            <div className="flex-1">
              <p className="font-medium text-fg">Face registration</p>
              <p className="text-[13px] text-fg-2">{me.has_face ? "Registered. An admin can reset it." : "Not registered yet"}</p>
            </div>
            {!me.has_face && (
              <ButtonLink to="/student/face" size="sm" variant="primary">
                Register
              </ButtonLink>
            )}
          </Card>
        )}
        <Password />
      </div>
    </>
  );
}
