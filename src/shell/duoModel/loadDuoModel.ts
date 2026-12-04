// Opens Apple's iPhone Duo model exactly as Apple publishes it (a .usdz archive), unfolded.
//
// Apple's file is several layers stacked together: the phone itself, plus a top layer that says
// how it differs when open or shut and in each colour. three.js can read each layer but cannot
// stack them, so this does the stacking: it merges the layers for the open, Star White phone into
// one, and hands that to three.js. (This used to need a separate Python step; now it happens in
// the browser, so the file only has to be downloaded — see scripts/fetch-duo-model.mjs.)
import type * as THREE from 'three';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import { USDCParser } from 'three/addons/loaders/usd/USDCParser.js';
import type { UsdLayer, UsdSpec } from 'three/addons/loaders/usd/USDCParser.js';
import { USDComposer } from 'three/addons/loaders/usd/USDComposer.js';

/** Which of Apple's variants to show: the unfolded phone, in Star White. */
const VARIANTS: Record<string, string> = { Pose: 'Landscape', Color: 'Star_White' };

const CRATE_MAGIC = 'PXR-USDC';
const LAYER_FILE = /\.usd[c]?$/i;
const IMAGE_FILE = /\.(png|jpe?g|avif)$/i;
// A variant's part of a path, e.g. "/{Pose=Landscape}". An empty value names the set itself.
const VARIANT_STEP = /\/\{(\w+)=(\w*)\}/g;
const VARIANT_SET = /\{\w+=\}/;
const ENDS_IN_VARIANT = /\{\w+=\w+\}$/;
// Lists that add up across layers (everything else: the stronger layer's value wins).
const LIST_FIELDS = new Set(['primChildren', 'properties']);
// Stacking instructions, all carried out here, so three.js must not see them.
const STACKING_FIELDS = new Set([
  'payload',
  'references',
  'variantSelection',
  'variantSetNames',
  'variantSetChildren',
  'variantChildren',
]);
const DEFINES = 0; // a "specifier" of 0 defines a part; other values only adjust one
const TEXTURE_INPUT = 'inputs:file';
const EXTENT = '.extent';

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Adds a (stronger) layer's entry on top of what is already in `stack`. */
const addSpec = (stack: Record<string, UsdSpec>, path: string, spec: UsdSpec): void => {
  const existing = stack[path];
  const fields: Record<string, unknown> = existing?.fields ?? {};
  for (const [key, value] of Object.entries(spec.fields ?? {})) {
    if (STACKING_FIELDS.has(key)) continue;
    const current = fields[key];
    if (LIST_FIELDS.has(key) && Array.isArray(current) && Array.isArray(value)) {
      fields[key] = [...new Set<unknown>([...current, ...value])];
    } else if (key === 'specifier' && current === DEFINES) {
      // An adjustment never un-defines the part it adjusts.
    } else if (key === 'typeName' && current !== undefined) {
      // Nor does it change what kind of part it is.
    } else {
      fields[key] = value;
    }
  }
  stack[path] = { specType: existing?.specType ?? spec.specType, fields };
};

/** How wide a layer's parts reach, side to side (the unfolded screen is the widest). */
const widthOf = (layer: UsdLayer): number => {
  let width = 0;
  for (const [path, spec] of Object.entries(layer.specsByPath)) {
    const extent = spec.fields?.default;
    if (path.endsWith(EXTENT) && extent instanceof Float32Array && extent.length >= 6) {
      width = Math.max(width, (extent[3] ?? 0) - (extent[0] ?? 0));
    }
  }
  return width;
};

/** Loads the model. Rejects if the file is missing or isn't laid out the way Apple's is. */
export const loadDuoModel = async (url: string): Promise<THREE.Group> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The iPhone Duo model was not found (${response.status}).`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  // A .usdz is a zip archive ("PK"). Anything else is the dev server's "not found" page.
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('The iPhone Duo model has not been downloaded.');
  const files = unzipSync(bytes);

  const parser = new USDCParser();
  const textures: Record<string, Uint8Array> = {};
  const layers: UsdLayer[] = [];
  for (const [name, data] of Object.entries(files)) {
    if (IMAGE_FILE.test(name)) textures[fileName(name)] = data;
    if (!LAYER_FILE.test(name)) continue;
    if (new TextDecoder().decode(data.subarray(0, CRATE_MAGIC.length)) !== CRATE_MAGIC) continue;
    const copy = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    layers.push(parser.parseData(copy));
  }
  // The archive's first layer is the top one. Of the rest, the biggest is the phone itself and
  // the others are the bending parts (inner screen and hinge), one layer per pose.
  const [top, ...rest] = layers;
  if (!top || rest.length === 0) throw new Error('The iPhone Duo model is not laid out as expected.');
  const size = (layer: UsdLayer) => Object.keys(layer.specsByPath).length;
  const phone = rest.reduce((biggest, layer) => (size(layer) > size(biggest) ? layer : biggest));
  const poses = rest.filter((layer) => layer !== phone);
  const unfolded = poses.reduce<UsdLayer | null>(
    (widest, layer) => (!widest || widthOf(layer) > widthOf(widest) ? layer : widest),
    null,
  );

  // Which variants are chosen: ours, plus any that those in turn choose.
  const chosen: Record<string, string> = { ...VARIANTS };
  const isChosen = (path: string) => {
    for (const [, set, value] of path.matchAll(VARIANT_STEP)) if (!set || chosen[set] !== value) return false;
    return true;
  };
  const variantPaths = Object.keys(top.specsByPath).filter((path) => path.includes('{') && !VARIANT_SET.test(path));
  for (let changed = true; changed; ) {
    changed = false;
    for (const path of variantPaths) {
      if (!isChosen(path)) continue;
      const selection = top.specsByPath[path]?.fields?.variantSelection;
      if (!selection || typeof selection !== 'object') continue;
      for (const [set, value] of Object.entries(selection as Record<string, unknown>)) {
        if (set in chosen || typeof value !== 'string') continue;
        chosen[set] = value;
        changed = true;
      }
    }
  }

  // Stack the layers, weakest first.
  const stack: Record<string, UsdSpec> = {};
  for (const [path, spec] of Object.entries(phone.specsByPath)) addSpec(stack, path, spec);
  if (unfolded) {
    // The pose layer hangs off the part whose chosen variant refers to it.
    const mount = variantPaths
      .find((path) => ENDS_IN_VARIANT.test(path) && isChosen(path) && 'references' in (top.specsByPath[path]?.fields ?? {}))
      ?.replace(VARIANT_STEP, '');
    const root = unfolded.specsByPath['/']?.fields?.defaultPrim;
    if (mount && typeof root === 'string') {
      for (const [path, spec] of Object.entries(unfolded.specsByPath)) {
        if (path !== '/') addSpec(stack, mount + path.slice(root.length + 1), spec);
      }
    }
  }
  for (const path of variantPaths) {
    const spec = top.specsByPath[path];
    if (spec && isChosen(path)) addSpec(stack, path.replace(VARIANT_STEP, ''), spec);
  }
  for (const [path, spec] of Object.entries(top.specsByPath)) {
    if (!path.includes('{')) addSpec(stack, path, spec);
  }
  // Textures are looked up by file name alone (the layers disagree about the folder).
  for (const [path, spec] of Object.entries(stack)) {
    const file = spec.fields?.default;
    if (path.endsWith(TEXTURE_INPUT) && typeof file === 'string' && spec.fields) spec.fields.default = fileName(file);
  }

  const composer = new USDComposer();
  const model = composer.compose({ specsByPath: stack }, textures, {}, '');
  await Promise.all(composer.texturePromises);
  return model;
};
