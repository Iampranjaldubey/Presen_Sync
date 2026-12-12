// Face detection runs in the browser to turn a camera frame into a 128-number
// descriptor. The comparison against the enrolled face happens on the server.
type FaceApi = typeof import("@vladmandic/face-api");

let loading: Promise<FaceApi> | null = null;

/** Load the face-api bundle and its model weights once, on first use. */
export function loadFaceApi(): Promise<FaceApi> {
  loading ??= (async () => {
    const faceapi = await import("@vladmandic/face-api");
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);
    return faceapi;
  })().catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}

export interface FaceSample {
  descriptor: number[];
  /** Eye openness; drops sharply during a blink. */
  ear: number;
  box: { x: number; y: number; width: number; height: number };
}

type Point = { x: number; y: number };
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Eye aspect ratio from the six eye landmarks (Soukupová and Čech, 2016).
function eyeAspect(eye: Point[]): number {
  return (dist(eye[1], eye[5]) + dist(eye[2], eye[4])) / (2 * dist(eye[0], eye[3]));
}

export async function sampleFace(video: HTMLVideoElement): Promise<FaceSample | null> {
  const faceapi = await loadFaceApi();
  const result = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptor();
  if (!result) return null;
  const lm = result.landmarks;
  return {
    descriptor: Array.from(result.descriptor),
    ear: (eyeAspect(lm.getLeftEye()) + eyeAspect(lm.getRightEye())) / 2,
    box: result.detection.box,
  };
}

/** Average several descriptors into one; steadier than a single frame. */
export function averageDescriptor(samples: number[][]): number[] {
  const out = new Array<number>(128).fill(0);
  for (const s of samples) for (let i = 0; i < 128; i++) out[i] += s[i] / samples.length;
  return out;
}

export async function openCamera(video: HTMLVideoElement): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  return stream;
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}
