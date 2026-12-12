import { Megaphone, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useToast } from "../components/toast";
import { Alert, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, PageHeader, Select, Skeleton, Textarea } from "../components/ui";
import { useMe } from "../lib/auth";
import { fmt, relative } from "../lib/format";
import { useAnnouncements, useCourses, useDeleteAnnouncement, usePostAnnouncement } from "../lib/queries";

function Composer() {
  const me = useMe();
  const courses = useCourses();
  const post = usePostAnnouncement();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [courseId, setCourseId] = useState("");

  const options = courses.data ?? [];
  const target = courseId || (me.role === "admin" ? "" : options[0]?.id ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    post.mutate(
      { title: title.trim(), body: body.trim(), course_id: target || null },
      {
        onSuccess: () => {
          toast("Announcement posted");
          setTitle("");
          setBody("");
        },
      },
    );
  };

  if (me.role === "teacher" && courses.data && options.length === 0) return null;

  return (
    <Card className="self-start">
      <CardHeader title="Post an announcement" />
      <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-5">
        {post.isError && <Alert>{post.error.message}</Alert>}
        <Field label="To">
          {(id) => (
            <Select id={id} value={target} onChange={(e) => setCourseId(e.target.value)}>
              {me.role === "admin" && <option value="">Everyone</option>}
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />}</Field>
        <Field label="Message">{(id) => <Textarea id={id} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} />}</Field>
        <Button type="submit" variant="primary" loading={post.isPending} disabled={title.trim().length < 2 || !body.trim()}>
          Post
        </Button>
      </form>
    </Card>
  );
}

export default function Announcements() {
  const me = useMe();
  const list = useAnnouncements();
  const del = useDeleteAnnouncement();
  const canPost = me.role !== "student";

  return (
    <>
      <PageHeader title="Announcements" />
      <div className={canPost ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]" : ""}>
        <Card>
          {list.isPending ? (
            <div className="flex flex-col gap-3 p-5">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : list.isError ? (
            <ErrorState error={list.error} retry={list.refetch} />
          ) : list.data.length === 0 ? (
            <EmptyState icon={<Megaphone />} title="Nothing posted yet">
              {canPost ? "Posts to a course reach every student enrolled in it." : "Course and college notices show up here."}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {list.data.map((a) => (
                <li key={a.id} className="group px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[13px] text-fg-3">
                      <span className={a.course_code ? "font-mono" : ""}>{a.course_code ?? "Everyone"}</span> · {a.author_name ?? "Admin"} ·{" "}
                      <time dateTime={a.created_at} title={fmt.dayTime(a.created_at)}>
                        {relative(a.created_at)}
                      </time>
                    </p>
                    {canPost && (me.role === "admin" || a.author_id === me.id) && (
                      <button
                        onClick={() => confirm("Delete this announcement?") && del.mutate(a.id)}
                        className="rounded-md p-1 text-fg-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
                        aria-label="Delete announcement"
                      >
                        <Trash2 className="size-4" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 font-medium text-fg">{a.title}</p>
                  <p className="mt-1 whitespace-pre-line text-fg-2">{a.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {canPost && <Composer />}
      </div>
    </>
  );
}
