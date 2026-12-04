// Downloads Apple's iPhone Duo 3D model into public/duo-model/ (git-ignored).
//
// Runs by itself after `npm install` and before `npm run dev` / `npm run build`, so nobody has to
// do anything. The model belongs to Apple and is NOT part of this MIT-licensed template: it is
// fetched from apple.com onto your machine, never committed. If the download fails (offline, or
// Apple moved the file) this only prints a note; the template still runs, with a flat iPhone Duo.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODEL_URL =
  'https://www.apple.com/105/media/us/iphone-duo/2026/' +
  '9305e4b9-72d9-4c05-9381-b572adadd5e5/ar/iPhone_Duo_e-sim_Star-White_Variant.usdz';
// The fingerprint (SHA-256) of the exact file ScreenKit was built and tested with. A download
// that doesn't match it is not saved, so a changed or tampered file can never end up in the app.
// If Apple replaces the model, check the new file and update this value along with MODEL_URL.
const MODEL_SHA256 = '5cab2ea636da0bc0b06c8abf4809843498f7c1d680042b4f95e383b5c6a718b2';
const TIMEOUT_MS = 60_000;
const MIN_BYTES = 1_000_000; // anything smaller is an error page, not the model

const folder = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'duo-model');
const target = resolve(folder, 'iPhone_Duo.usdz');

const fingerprint = (bytes) => createHash('sha256').update(bytes).digest('hex');

const exists = await readFile(target).then((bytes) => fingerprint(bytes) === MODEL_SHA256, () => false);
if (!exists) {
  try {
    console.log("Downloading Apple's iPhone Duo 3D model (about 8 MB, one time)...");
    const response = await fetch(MODEL_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`apple.com answered ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    // A .usdz is a zip archive: it starts with "PK".
    if (bytes.length < MIN_BYTES || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      throw new Error('the download was not a 3D model');
    }
    if (fingerprint(bytes) !== MODEL_SHA256) {
      throw new Error('apple.com sent a different file from the one ScreenKit was tested with, so it was not saved');
    }
    await mkdir(folder, { recursive: true });
    const partial = `${target}.partial`;
    await writeFile(partial, bytes);
    await rename(partial, target);
    // Left over from the older, Python-prepared copy of the model.
    await rm(resolve(folder, 'iPhone_Duo_Render.usdc'), { force: true });
    await rm(resolve(folder, 'textures'), { recursive: true, force: true });
    console.log('iPhone Duo 3D model ready.');
  } catch (error) {
    console.warn(
      `Could not download the iPhone Duo 3D model (${error instanceof Error ? error.message : error}). ` +
        'The iPhone Duo will appear flat until it downloads; it is retried each time the template starts.',
    );
  }
}
