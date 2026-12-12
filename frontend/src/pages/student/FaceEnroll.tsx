import { Check, ScanFace, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { FaceCapture } from "../../components/FaceCapture";
import { Alert, Button, ButtonLink, Card, PageHeader } from "../../components/ui";
import { useMe } from "../../lib/auth";
import { useEnrollFace } from "../../lib/queries";

export default function FaceEnroll() {
  const me = useMe();
  const enroll = useEnrollFace();
  const [started, setStarted] = useState(false);

  if (me.has_face) {
    return (
      <>
        <PageHeader title="Face registration" />
        <Card className="flex flex-col items-center gap-4 px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
            <Check className="size-6" />
          </span>
          <div>
            <p className="font-medium text-fg">Your face is registered</p>
            <p className="mt-1 max-w-sm text-[13px] text-fg-2">
              To replace it, for example after a big change in appearance, ask an admin to reset it. Students can't change it
              themselves, so nobody can register a friend's face in their place.
            </p>
          </div>
          <ButtonLink to="/student/check-in" variant="primary">
            Go to check-in
          </ButtonLink>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Register your face" description="Do this once. Lectures that need a face check compare against it." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="px-4 py-6 sm:px-8">
          {enroll.isError && <Alert className="mb-4">{enroll.error.message}</Alert>}
          {started ? (
            <FaceCapture prompt="Hold still, then blink once" onCapture={(d) => enroll.mutate(d)} />
          ) : (
            <div className="flex flex-col items-center gap-4 py-10 text-center">
              <ScanFace className="size-8 text-fg-3" strokeWidth={1.5} aria-hidden />
              <p className="max-w-xs text-fg-2">Find even light, take off sunglasses or a mask, and face the camera directly.</p>
              <Button variant="primary" size="lg" onClick={() => setStarted(true)}>
                Start camera
              </Button>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <p className="flex items-center gap-2 font-medium text-fg">
            <ShieldCheck className="size-[18px] text-fg-3" strokeWidth={1.5} aria-hidden />
            What gets stored
          </p>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-[13px] text-fg-2">
            <li>No photo or video leaves your phone.</li>
            <li>The browser turns your face into 128 numbers, a face descriptor, and only those are sent.</li>
            <li>At check-in, the server compares a new descriptor with this one. Your teacher sees the result, not the data.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
