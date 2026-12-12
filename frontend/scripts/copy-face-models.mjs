// Copies the face-api model weights the app uses into public/models.
// Runs before dev and build so the ~6 MB of weights stay out of git.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules/@vladmandic/face-api/model");
const dest = join(root, "public/models");
const models = ["tiny_face_detector_model", "face_landmark_68_model", "face_recognition_model"];

mkdirSync(dest, { recursive: true });
for (const name of models) {
  for (const ext of ["-weights_manifest.json", ".bin"]) {
    const file = name + ext;
    if (!existsSync(join(dest, file))) copyFileSync(join(src, file), join(dest, file));
  }
}
console.log(`face models ready in public/models`);
