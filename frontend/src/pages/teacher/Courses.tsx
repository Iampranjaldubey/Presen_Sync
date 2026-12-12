import { BookOpen, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Modal } from "../../components/Modal";
import { Alert, Button, Card, EmptyState, ErrorState, Field, Input, PageHeader, Skeleton } from "../../components/ui";
import { useMe } from "../../lib/auth";
import { useCourses, useCreateCourse } from "../../lib/queries";

function NewCourse({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateCourse();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate({ code, name }, { onSuccess: (c) => navigate(`/teacher/courses/${c.id}`) });
  };

  return (
    <Modal open={open} onClose={onClose} title="New course" description="Students join with a code you'll get next.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        {create.isError && <Alert>{create.error.message}</Alert>}
        <Field label="Course code" hint="Letters, numbers and dashes, like CS301">
          {(id) => <Input id={id} value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} required className="font-mono uppercase" />}
        </Field>
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />}</Field>
        <div className="mt-1 flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={create.isPending} disabled={code.length < 2 || name.length < 2}>
            Create course
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function TeacherCourses() {
  const me = useMe();
  const courses = useCourses();
  const [creating, setCreating] = useState(false);

  return (
    <>
      <PageHeader
        title="Courses"
        description={me.role === "admin" ? "Every course in the college" : undefined}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            New course
          </Button>
        }
      />
      <Card>
        {courses.isPending ? (
          <div className="flex flex-col gap-3 p-5">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : courses.isError ? (
          <ErrorState error={courses.error} retry={courses.refetch} />
        ) : courses.data.length === 0 ? (
          <EmptyState icon={<BookOpen />} title="No courses yet">
            Create a course, then share its join code with your students.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[13px] text-fg-3">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-normal">Course</th>
                  {me.role === "admin" && <th className="px-5 py-2.5 font-normal">Teacher</th>}
                  <th className="px-5 py-2.5 text-right font-normal">Students</th>
                  <th className="px-5 py-2.5 font-normal">Join code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {courses.data.map((c) => (
                  <tr key={c.id} className="transition-colors duration-150 hover:bg-raised">
                    <td className="px-5 py-3">
                      <Link to={`/teacher/courses/${c.id}`} className="block">
                        <span className="font-mono text-[13px] text-fg-2">{c.code}</span>
                        <span className="ml-2 font-medium text-fg">{c.name}</span>
                      </Link>
                    </td>
                    {me.role === "admin" && <td className="px-5 py-3 text-fg-2">{c.teacher_name}</td>}
                    <td className="px-5 py-3 text-right tnum text-fg">{c.student_count}</td>
                    <td className="px-5 py-3 font-mono text-[13px] text-fg-2">{c.join_code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <NewCourse open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
