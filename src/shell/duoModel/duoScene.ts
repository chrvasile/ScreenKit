// Apple's iPhone Duo 3D model, folding in the browser.
//
// Adapted from the MIT-licensed "iPhone Duo · Fold Preview" by chuspeeism
// (https://github.com/chuspeeism/iphone-duo): the fold deformation and the screen-handoff shader
// (fixed front-view projection, blur and darkening that follow the image) are theirs. The model
// itself belongs to Apple and is downloaded automatically — see scripts/fetch-duo-model.mjs.
//
// Everything here is in the model's own units (centimetres, roughly). The half with the rear camera
// stays put; the cover half — the outer screen is on its back — swings round the hinge.
import * as THREE from 'three';
import { cubicBezier } from 'framer-motion';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const DUO_MODEL_URL = '/duo-model/iPhone_Duo.usdz';

import {
  CLOSED_CENTER_X,
  EYE_DISTANCE,
  HINGE_Z,
  INNER_FRAME,
  INNER_PLANE_Z,
  MODEL_Y_OFFSET,
  OUTER_FRAME,
  OUTER_SCALE,
  duoOuterLag,
} from './duoLayout';
import type { ScreenKind } from './duoLayout';
import { loadDuoModel } from './loadDuoModel';
import { DUO_INNER_FROM, DUO_MAX_ANGLE, DUO_POSE_EASE, DUO_SHUT_BY, DUO_TURN_MS } from '../duo';
import { MotionDuration } from '../../design-system/tokens';

const MOVING_GROUP = 'upTUAKvMVkPOMKq';
const FIXED_GROUP = 'SiftyleUEEZwLhF';
const FLEXIBLE_MESHES = ['JnJdTkxbQgUtLwU', 'xdyyaajWsatVNxN', 'UXtsBZYlaUvHoEh', 'MvKPXGSdYDVvSpk'];
const INNER_SCREEN_MESH = 'UXtsBZYlaUvHoEh';
const OUTER_SCREEN_MESH = 'hhgAIoCGsHXeDPY';
const BLUR_RADIUS = '84.0'; // strongest blur, in source-image pixels

// How far the hinge has folded (radians from flat) when the folding view hands over to the shut phone,
// and the fold the inner picture's effect has reached by then (just short of edge-on).
const HAND_FOLD_MAX = THREE.MathUtils.degToRad(DUO_MAX_ANGLE - DUO_INNER_FROM);
const PICTURE_FOLD_MAX = THREE.MathUtils.degToRad(80);

// Once the hinge comes to rest part-folded, the picture settles onto the glass (sharp, no blur)
// over this long, and lifts off again as quickly when the hinge next moves.
const SETTLE_MS = MotionDuration.normal;

// How long to wait for an animation frame before drawing anyway (see requestRender).
const FRAME_FALLBACK_MS = 100;

const turnEase = cubicBezier(...DUO_POSE_EASE);
// While the phone turns, the screen fades from the picture of the old orientation to the picture
// of the new one. The fade is kept to the middle of the turn (these are shares of a quarter turn).
const TURN_FADE_FROM = 0.2;
const TURN_FADE_TO = 0.8;
// The cosine and sine of each whole quarter turn, exactly (so a resting picture is not resampled).
const QUARTER_TURNS: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const wrap = (value: number, by: number) => ((value % by) + by) % by;
/** The cosine and sine of a number of quarter turns. */
const quarterTurn = (turns: number): readonly [number, number] => {
  const exact = Number.isInteger(turns) ? QUARTER_TURNS[wrap(turns, 4)] : undefined;
  return exact ?? [Math.cos((turns * Math.PI) / 2), Math.sin((turns * Math.PI) / 2)];
};

const screenShader = /* glsl */ `
#ifdef USE_MAP
uniform float foldAngle;
uniform float uiFold;
uniform vec2 uiPixel;
uniform vec4 uiFrame;
uniform vec2 uiGradient;
uniform vec3 uiReferenceEye;
// How far the glass is turned from the way up its picture is (cosine, sine), the size of each
// picture as it is seen upright, and how much of the second picture (the orientation being turned
// away from) shows.
uniform vec2 uiTurn;
uniform vec2 uiSize;
uniform vec2 uiSize2;
uniform float uiMix;
uniform sampler2D uiMap2;
varying vec3 vUIPosition;
// A picture stays upright as you look at it while the phone turns under it (as on a real phone
// that is being rotated). This is where a point of the glass falls on such a picture.
vec2 pictureUV(vec2 glassUV, vec2 size) {
  vec2 p = (glassUV - 0.5) * uiFrame.zw;
  p = vec2(uiTurn.x * p.x - uiTurn.y * p.y, uiTurn.y * p.x + uiTurn.x * p.y);
  return p / size + 0.5;
}
vec3 screenColor() {
  // Intersect the fixed front-view ray with the unfolded inner-screen plane.
  float depth = (${INNER_PLANE_Z} - uiReferenceEye.z) / (vUIPosition.z - uiReferenceEye.z);
  vec2 projected = uiReferenceEye.xy + (vUIPosition.xy - uiReferenceEye.xy) * depth;
  vec2 sourceUV = (projected - uiFrame.xy) / uiFrame.zw;
  #ifdef INNER_UI
    float progress = clamp(uiFold / 1.570796327, 0.0, 1.0);
  #else
    // Anchor the image to the projected hinge-side edge of the outer screen.
    float c = cos(foldAngle), s = sin(foldAngle);
    vec2 hingeEdge = vec2(-0.23396, -0.27463 - ${HINGE_Z});
    vec2 foldedEdge = vec2(c * hingeEdge.x + s * hingeEdge.y,
      -s * hingeEdge.x + c * hingeEdge.y + ${HINGE_Z});
    float edgeDepth = (${INNER_PLANE_Z} - uiReferenceEye.z) / (foldedEdge.y - uiReferenceEye.z);
    float anchorX = uiReferenceEye.x + (foldedEdge.x - uiReferenceEye.x) * edgeDepth;
    sourceUV.x = uiGradient.x + (projected.x - anchorX) / uiFrame.z;
    float progress = clamp((3.141592654 - foldAngle) / 1.570796327, 0.0, 1.0);
  #endif
  float edge = (sourceUV.x - uiGradient.x) / (uiGradient.y - uiGradient.x);
  vec2 glassUV = sourceUV;
  sourceUV = pictureUV(glassUV, uiSize);
  float motion = smoothstep(0.0, 1.0, progress);
  float blurGradient = clamp(edge, 0.0, 1.0);
  float darkenGradient = clamp((edge - 0.2) / 0.8, 0.0, 1.0);
  float effect = motion * pow(darkenGradient, 1.35);
  float radius = ${BLUR_RADIUS} * motion * pow(blurGradient, 1.35);
  vec2 aa = max(fwidth(sourceUV), uiPixel * 0.5);
  vec2 dx = dFdx(sourceUV) / uiPixel;
  vec2 dy = dFdy(sourceUV) / uiPixel;
  float baseLod = log2(max(1.0, max(length(dx), length(dy))));
  vec2 coverage = smoothstep(-aa, aa, sourceUV)
    * (1.0 - smoothstep(vec2(1.0) - aa, vec2(1.0) + aa, sourceUV));
  vec3 color = textureLod(map, clamp(sourceUV, vec2(0.0), vec2(1.0)), baseLod).rgb * coverage.x * coverage.y;
  if (radius > 0.0) {
    // Use the same mip level at zero blur, then increase it continuously.
    float lod = max(baseLod, log2(max(1.0, radius)));
    vec2 footprint = max(aa, uiPixel * radius * 0.75);
    color = vec3(0.0);
    for (int y = -2; y <= 2; y++) {
      for (int x = -2; x <= 2; x++) {
        float wx = x == 0 ? 6.0 : (abs(x) == 1 ? 4.0 : 1.0);
        float wy = y == 0 ? 6.0 : (abs(y) == 1 ? 4.0 : 1.0);
        vec2 sampleUV = sourceUV + vec2(float(x), float(y)) * uiPixel * radius;
        // Blur the image and its coverage together so color spreads into the black margin.
        vec2 sampleCoverage = smoothstep(-footprint, footprint, sampleUV)
          * (1.0 - smoothstep(vec2(1.0) - footprint, vec2(1.0) + footprint, sampleUV));
        color += textureLod(map, clamp(sampleUV, vec2(0.0), vec2(1.0)), lod).rgb
          * sampleCoverage.x * sampleCoverage.y * wx * wy / 256.0;
      }
    }
  }
  if (uiMix > 0.0) {
    vec2 uv2 = pictureUV(glassUV, uiSize2);
    vec2 aa2 = max(fwidth(uv2), vec2(0.0001));
    vec2 coverage2 = smoothstep(-aa2, aa2, uv2)
      * (1.0 - smoothstep(vec2(1.0) - aa2, vec2(1.0) + aa2, uv2));
    vec3 color2 = texture(uiMap2, clamp(uv2, vec2(0.0), vec2(1.0))).rgb * coverage2.x * coverage2.y;
    color = mix(color, color2, uiMix);
  }
  return color * (1.0 - min(1.0, effect * 2.0));
}
#endif
`;

// The camera half stays in its original transform. Only the cover half rotates; the flexible
// display bends smoothly across a narrow strip at the hinge.
const foldShader = /* glsl */ `
uniform float foldAngle;
vec2 rotateHingeBy(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  p.y -= ${HINGE_Z};
  return vec2(c * p.x + s * p.y, -s * p.x + c * p.y + ${HINGE_Z});
}
vec2 rotateHinge(vec2 p) { return rotateHingeBy(p, foldAngle); }
#ifdef FLEXIBLE_SCREEN
vec4 bendStripBy(vec3 p, float angle) {
  float halfWidth = 0.35;
  if (p.x >= halfWidth) return vec4(p.x, p.z, 1.0, 0.0);
  if (p.x <= -halfWidth) return vec4(rotateHingeBy(p.xz, angle), cos(angle), -sin(angle));
  float t = (p.x + halfWidth) / (2.0 * halfWidth);
  float t2 = t*t, t3 = t2*t;
  vec2 a = rotateHingeBy(vec2(-halfWidth, p.z), angle);
  vec2 b = vec2(halfWidth, p.z);
  vec2 ta = 2.0 * halfWidth * vec2(cos(angle), -sin(angle));
  vec2 tb = vec2(2.0 * halfWidth, 0.0);
  vec2 point = (2.0*t3-3.0*t2+1.0)*a + (t3-2.0*t2+t)*ta + (-2.0*t3+3.0*t2)*b + (t3-t2)*tb;
  vec2 tangent = normalize((6.0*t2-6.0*t)*a + (3.0*t2-4.0*t+1.0)*ta + (-6.0*t2+6.0*t)*b + (3.0*t2-2.0*t)*tb);
  return vec4(point, tangent);
}
vec4 bendStrip(vec3 p) { return bendStripBy(p, foldAngle); }
#endif
`;

/** How a turn is shown: with photographs on the model's displays, or under the live screen. */
export type TurnStyle = 'pictures' | 'live';

/** One moment of a turn, for whoever lays the live screen over the model. */
export type TurnFrame = {
  /** Quarter turns anticlockwise the phone is drawn at (a whole number only at rest). */
  turn: number;
  /** How far the shut phone's content lags behind the phone, in quarter turns (see duoOuterLag). */
  outerLag: number;
  /** How much larger or smaller than at rest the phone is drawn. */
  zoom: number;
  /** How far through the turn this is, eased (0–1). */
  progress: number;
  /** The first moment of a turn, and the moment it is over. */
  start: boolean;
  done: boolean;
};

type ScreenState = {
  material: THREE.MeshBasicMaterial;
  texture: THREE.CanvasTexture | null;
  /** Whether the picture showing was taken with the phone a quarter turn off (sideways). */
  rotated: boolean;
  /** The picture of the orientation the phone is turning away from, while it turns. */
  previous: { texture: THREE.CanvasTexture; rotated: boolean } | null;
  frame: { value: THREE.Vector4 };
  gradient: { value: THREE.Vector2 };
  pixel: { value: THREE.Vector2 };
  turn: { value: THREE.Vector2 };
  size: { value: THREE.Vector2 };
  size2: { value: THREE.Vector2 };
  mix: { value: number };
  map2: { value: THREE.Texture | null };
};

export class DuoScene {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 250);
  private readonly phone = new THREE.Group();
  // The whole phone turns about its hinge (pivot), so both halves can fold towards the middle.
  private readonly pivot = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly bend = { value: 0 };
  // The fold the inner picture's blur-and-smear effect is worked out for. That effect was made for
  // a cover that goes edge-on at a right angle; here the phone stays in view down to DUO_INNER_FROM,
  // so the effect is spread across that whole in-hand fold instead (see PICTURE_FOLD_MAX).
  private readonly pictureFold = { value: 0 };
  private readonly eye = { value: new THREE.Vector3(0, 0, EYE_DISTANCE) };
  private readonly screens: Record<ScreenKind, ScreenState>;
  private angle = 180;
  // Quarter turns anticlockwise: where the phone is heading (a whole number) and where it is drawn.
  private turns = 0;
  private turn = 0;
  private turning = false;
  private turnFrom = 0;
  private turnStartedAt: number | null = null;
  private turnWarmUp = 0;
  private turnFrame = 0;
  private turnTimer = 0;
  private turnProgress = 0;
  // 'live' while the real screen is shown over the model for the length of a turn: the model's
  // displays are then plain black glass, and the model is drawn in step with the page.
  private turnStyle: TurnStyle = 'pictures';
  // The shut phone's content can lag a quarter turn behind the phone (see duoOuterLag).
  private outerLag = 0;
  private outerLagFrom = 0;
  // The page zoom the phone is shown at, and the zoom it is drawn as (they differ during a turn,
  // when the page zoom has already jumped to the new orientation's and the phone glides there).
  private stageScale = 1;
  private drawnScale = 1;
  private scaleFrom = 1;
  private loaded = false;
  /** Called when a turn has finished (or was called off). */
  onTurnEnd: (() => void) | null = null;
  /** Called at every moment of a 'live' turn, before the model is drawn (see TurnFrame). */
  onTurnFrame: ((frame: TurnFrame) => void) | null = null;
  // 0 = the picture carries the folding effect; 1 = it lies sharp on the glass (hinge at rest).
  private settle = 0;
  private settleGoal = 0;
  private settleFrame = 0;
  private settleTimer = 0;
  private settleLast = 0;
  private frameRequest = 0;
  private frameFallback = 0;
  private disposed = false;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.canvas = this.renderer.domElement;

    const environment = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(environment, 0.04).texture;
    environment.dispose();
    pmrem.dispose();
    this.scene.environmentIntensity = 1.35;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb5baa8, 1.8));
    const key = new THREE.DirectionalLight(0xfffcf5, 2.6);
    key.position.set(-15, 25, 30);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xe8edf5, 2);
    rim.position.set(15, 5, -15);
    this.scene.add(rim);
    this.pivot.position.z = HINGE_Z;
    this.body.position.z = -HINGE_Z;
    this.pivot.add(this.body);
    this.phone.add(this.pivot);
    this.scene.add(this.phone);

    const makeScreen = (kind: ScreenKind): ScreenState => {
      const frame = kind === 'inner' ? INNER_FRAME : OUTER_FRAME;
      const vector = new THREE.Vector4(frame.x, frame.y, frame.width, frame.height);
      if (kind === 'outer') vector.multiplyScalar(OUTER_SCALE);
      return {
        // Black until a snapshot of the real screen arrives.
        material: new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false }),
        texture: null,
        rotated: false,
        previous: null,
        frame: { value: vector },
        gradient: { value: new THREE.Vector2(kind === 'inner' ? 0.5 : 0, kind === 'inner' ? 0 : 1) },
        pixel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
        turn: { value: new THREE.Vector2(1, 0) },
        size: { value: new THREE.Vector2(vector.z, vector.w) },
        size2: { value: new THREE.Vector2(vector.w, vector.z) },
        mix: { value: 0 },
        map2: { value: null },
      };
    };
    this.screens = { inner: makeScreen('inner'), outer: makeScreen('outer') };
  }

  /** Loads Apple's model. Rejects if it has not been downloaded (scripts/fetch-duo-model.mjs). */
  async load(url = DUO_MODEL_URL): Promise<void> {
    const model = await loadDuoModel(url);
    if (this.disposed) return;
    model.scale.multiplyScalar(100);
    model.updateMatrixWorld(true);
    let meshes = 0;
    model.traverse((object) => {
      const source = object as THREE.Mesh;
      if (!source.isMesh) return;
      const geometry = source.geometry.clone().applyMatrix4(source.matrixWorld);
      geometry.translate(0, MODEL_Y_OFFSET, 0);
      let ancestor: THREE.Object3D | null = source;
      while (ancestor && ancestor.name !== MOVING_GROUP && ancestor.name !== FIXED_GROUP) ancestor = ancestor.parent;
      const moving = ancestor?.name === MOVING_GROUP;
      const flexible = FLEXIBLE_MESHES.includes(source.name);
      const kind: ScreenKind | null =
        source.name === INNER_SCREEN_MESH ? 'inner' : source.name === OUTER_SCREEN_MESH ? 'outer' : null;
      const sourceMaterial = Array.isArray(source.material) ? source.material[0] : source.material;
      const material: THREE.Material = kind ? this.screens[kind].material : (sourceMaterial as THREE.Material).clone();
      if (moving || flexible) {
        material.onBeforeCompile = (shader) => {
          shader.uniforms.foldAngle = this.bend;
          shader.uniforms.uiFold = this.pictureFold;
          if (kind) {
            const screen = this.screens[kind];
            shader.uniforms.uiFrame = screen.frame;
            shader.uniforms.uiGradient = screen.gradient;
            shader.uniforms.uiReferenceEye = this.eye;
            shader.uniforms.uiPixel = screen.pixel;
            shader.uniforms.uiTurn = screen.turn;
            shader.uniforms.uiSize = screen.size;
            shader.uniforms.uiSize2 = screen.size2;
            shader.uniforms.uiMix = screen.mix;
            shader.uniforms.uiMap2 = screen.map2;
            shader.fragmentShader = shader.fragmentShader
              .replace(
                '#include <map_pars_fragment>',
                `#include <map_pars_fragment>\n${kind === 'inner' ? '#define INNER_UI' : ''}\n${screenShader}`,
              )
              .replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor.rgb *= screenColor();\n#endif');
            // The inner picture is laid out as if the cover were at the picture's own (gentler) fold.
            shader.vertexShader = `varying vec3 vUIPosition;\nuniform float uiFold;\n${shader.vertexShader}`.replace(
              '#include <project_vertex>',
              kind === 'inner'
                ? 'vec4 uiStrip = bendStripBy(position, uiFold);\nvUIPosition = vec3(uiStrip.x, position.y, uiStrip.y);\n#include <project_vertex>'
                : 'vUIPosition = transformed;\n#include <project_vertex>',
            );
          }
          shader.vertexShader = `${flexible ? '#define FLEXIBLE_SCREEN\n' : ''}${foldShader}\n${shader.vertexShader}`
            .replace(
              '#include <begin_vertex>',
              flexible
                ? 'vec4 folded = bendStrip(position);\nvec3 transformed = vec3(folded.x, position.y, folded.y);'
                : 'vec2 folded = rotateHinge(position.xz);\nvec3 transformed = vec3(folded.x, position.y, folded.y);',
            )
            .replace(
              '#include <beginnormal_vertex>',
              `vec3 objectNormal = vec3(normal);
              ${flexible ? 'vec4 strip = bendStrip(position); float a = atan(-strip.w, strip.z);' : 'float a = foldAngle;'}
              objectNormal.x = cos(a) * normal.x + sin(a) * normal.z;
              objectNormal.z = -sin(a) * normal.x + cos(a) * normal.z;`,
            );
        };
        material.customProgramCacheKey = () => `${flexible ? 'fold-flexible' : 'fold-cover'}-${kind ?? 'body'}`;
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = source.name;
      mesh.frustumCulled = false;
      this.body.add(mesh);
      meshes++;
    });
    if (meshes === 0) throw new Error('The iPhone Duo model contained no meshes.');
    this.loaded = true;
    this.update();
  }

  /** Size of the canvas in CSS pixels, and how many pixels one model unit covers on the open inner screen. */
  setSize(width: number, height: number, pixelsPerUnit: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Pick the field of view so the open inner screen is exactly `pixelsPerUnit` per unit.
    this.camera.fov = THREE.MathUtils.radToDeg(
      2 * Math.atan(height / 2 / (pixelsPerUnit * (EYE_DISTANCE - INNER_PLANE_Z))),
    );
    this.camera.updateProjectionMatrix();
    this.update();
  }

  /** Hinge angle in degrees: 180 = flat open, 0 = shut. */
  setAngle(angle: number): void {
    this.angle = angle;
    this.update();
  }

  /**
   * How the phone is held and shown: `turns` quarter turns anticlockwise (0–3), at the page zoom
   * `stageScale`. With `animate`, a change of turns is a smooth turn the short way round, and the
   * phone glides from the size it had on the page to the size the new orientation gives it.
   * A 'pictures' turn shows photographs on the model's displays; a 'live' one leaves the displays
   * black for the real screen to be laid over them (see onTurnFrame).
   */
  setView(turns: number, stageScale: number, animate: TurnStyle | false): void {
    // The short way round: three quarter turns one way is one quarter turn the other way.
    let change = wrap(turns - this.turns, 4);
    if (change === 3) change = -1;
    if (change !== 0 && animate && this.loaded && stageScale > 0) {
      this.turnFrom = this.turn;
      this.outerLagFrom = this.outerLag;
      this.scaleFrom = this.drawnScale;
      this.turns += change;
      this.stageScale = stageScale;
      this.turning = true;
      this.turnStyle = animate;
      this.turnProgress = 0;
      // The clock starts once the page has caught up with its new layout (see stepTurn).
      this.turnStartedAt = null;
      this.turnWarmUp = 1;
      this.reportTurn({ start: true });
      this.update();
      this.scheduleTurn();
      return;
    }
    this.stageScale = stageScale;
    if (change !== 0) {
      this.turns += change;
      this.endTurn();
      return;
    }
    if (!this.turning) this.drawnScale = stageScale;
    else this.reportTurn();
    this.update();
  }

  /** Ends a turn that is under way at once, with the phone where it was heading. */
  finishTurn(): void {
    if (this.turning) this.endTurn();
  }

  private get live(): boolean {
    return this.turning && this.turnStyle === 'live';
  }

  private reportTurn(moment: { start?: boolean; done?: boolean } = {}): void {
    if (this.turnStyle !== 'live') return;
    this.onTurnFrame?.({
      turn: this.turn,
      outerLag: this.outerLag,
      zoom: this.stageScale > 0 ? this.drawnScale / this.stageScale : 1,
      progress: this.turnProgress,
      start: moment.start ?? false,
      done: moment.done ?? false,
    });
  }

  private scheduleTurn(): void {
    cancelAnimationFrame(this.turnFrame);
    window.clearTimeout(this.turnTimer);
    // Asked for both ways, like the drawing itself, so the turn finishes even in a hidden tab.
    const next = () => this.stepTurn();
    this.turnFrame = requestAnimationFrame(next);
    this.turnTimer = window.setTimeout(next, FRAME_FALLBACK_MS);
  }

  private stepTurn(): void {
    cancelAnimationFrame(this.turnFrame);
    window.clearTimeout(this.turnTimer);
    if (this.disposed || !this.turning) return;
    // Turning the phone lays the whole screen out again, which can hold the page up for a moment.
    // The first frame is left for that, so the turn is timed from when the page can keep up.
    if (this.turnWarmUp > 0) {
      this.turnWarmUp -= 1;
      this.scheduleTurn();
      return;
    }
    const now = performance.now();
    if (this.turnStartedAt === null) this.turnStartedAt = now;
    const progress = Math.min((now - this.turnStartedAt) / DUO_TURN_MS, 1);
    if (progress >= 1) {
      this.endTurn();
      return;
    }
    const eased = turnEase(progress);
    this.turnProgress = eased;
    this.turn = THREE.MathUtils.lerp(this.turnFrom, this.turns, eased);
    this.outerLag = THREE.MathUtils.lerp(this.outerLagFrom, duoOuterLag(this.turns), eased);
    this.drawnScale = THREE.MathUtils.lerp(this.scaleFrom, this.stageScale, eased);
    this.reportTurn();
    this.update();
    this.scheduleTurn();
  }

  /** The phone is where it was heading. */
  private endTurn(): void {
    cancelAnimationFrame(this.turnFrame);
    window.clearTimeout(this.turnTimer);
    const wasTurning = this.turning;
    const wasLive = this.live;
    this.turning = false;
    this.turns = wrap(this.turns, 4);
    this.turn = this.turns;
    this.outerLag = duoOuterLag(this.turns);
    this.drawnScale = this.stageScale;
    this.turnProgress = 1;
    if (wasLive) this.reportTurn({ done: true });
    this.update(wasLive);
    if (wasTurning) this.onTurnEnd?.();
  }

  /**
   * Tells the model whether the hinge has come to rest part-folded. At rest the inner picture
   * settles sharply onto the glass, like a real screen; while the hinge moves it carries the
   * folding effect (blur and darkening) instead.
   */
  setSettled(settled: boolean): void {
    const goal = settled ? 1 : 0;
    if (goal === this.settleGoal) return;
    this.settleGoal = goal;
    this.settleLast = performance.now();
    this.stepSettle();
  }

  private stepSettle(): void {
    cancelAnimationFrame(this.settleFrame);
    window.clearTimeout(this.settleTimer);
    if (this.disposed) return;
    const now = performance.now();
    const change = (now - this.settleLast) / SETTLE_MS;
    this.settleLast = now;
    this.settle =
      this.settleGoal > this.settle
        ? Math.min(this.settleGoal, this.settle + change)
        : Math.max(this.settleGoal, this.settle - change);
    this.update();
    if (this.settle === this.settleGoal) return;
    // Asked for both ways, like the drawing itself, so it finishes even in a hidden tab.
    const next = () => this.stepSettle();
    this.settleFrame = requestAnimationFrame(next);
    this.settleTimer = window.setTimeout(next, FRAME_FALLBACK_MS);
  }

  /**
   * Which point of the inner screen lies under a point of the canvas, while the phone is held
   * part-folded. Both are fractions (0–1) from the top-left: of the canvas going in, and of the
   * screen as you see it (already turned, for a rotated phone) coming out. Null if the point
   * misses the screen.
   */
  innerScreenPointAt(canvasX: number, canvasY: number): { x: number; y: number } | null {
    this.camera.updateMatrixWorld();
    this.body.updateWorldMatrix(true, false);
    const origin = this.camera.position.clone();
    const through = new THREE.Vector3(canvasX * 2 - 1, 1 - canvasY * 2, 0.5).unproject(this.camera);
    // Work in the phone's own flat-open frame, where the camera half has not moved.
    const toPhone = this.body.matrixWorld.clone().invert();
    origin.applyMatrix4(toPhone);
    const direction = through.applyMatrix4(toPhone).sub(origin);
    const fold = this.bend.value;
    const cos = Math.cos(fold);
    const sin = Math.sin(fold);
    const depth = INNER_PLANE_Z - HINGE_Z;
    let best: { along: number; up: number; distance: number } | null = null;
    const consider = (distance: number, along: number) => {
      if (!(distance > 0) || (best && best.distance <= distance)) return;
      best = { along, up: origin.y + direction.y * distance, distance };
    };
    // The camera half: still flat, to the right of the hinge.
    if (direction.z !== 0) {
      const distance = (INNER_PLANE_Z - origin.z) / direction.z;
      const x = origin.x + direction.x * distance;
      if (x >= 0) consider(distance, x);
    }
    // The cover half: the same flat sheet swung about the hinge (see rotateHingeBy in the shader).
    const facing = sin * direction.x + cos * direction.z;
    if (facing !== 0) {
      const startX = sin * depth;
      const startZ = cos * depth + HINGE_Z;
      const distance = (sin * (startX - origin.x) + cos * (startZ - origin.z)) / facing;
      const x = origin.x + direction.x * distance - startX;
      const z = origin.z + direction.z * distance - startZ;
      const along = cos * x - sin * z;
      if (along <= 0) consider(distance, along);
    }
    const hit = best as { along: number; up: number; distance: number } | null;
    if (!hit) return null;
    const across = (hit.along - INNER_FRAME.x) / INNER_FRAME.width;
    const down = 1 - (hit.up - INNER_FRAME.y) / INNER_FRAME.height;
    if (across < 0 || across > 1 || down < 0 || down > 1) return null;
    // The screen is seen upright however the phone is turned; the glass turns with the phone.
    switch (wrap(this.turns, 4)) {
      case 1:
        return { x: down, y: 1 - across };
      case 2:
        return { x: 1 - across, y: 1 - down };
      case 3:
        return { x: 1 - down, y: across };
      default:
        return { x: across, y: down };
    }
  }

  /**
   * Shows a snapshot of the real screen on one of the model's displays. The snapshot is of the
   * screen as you see it; `snapshotRotated` says it was taken with the phone a quarter turn off
   * (sideways), so it is a quarter turn round on the glass. A picture taken the other way round
   * from the one showing is the phone's new orientation: the old picture is kept beside it, and the
   * screen fades from one to the other as the phone turns (see update).
   */
  setScreen(kind: ScreenKind, snapshot: HTMLCanvasElement | null, snapshotRotated: boolean): void {
    const screen = this.screens[kind];
    if (!snapshot) {
      screen.texture?.dispose();
      screen.texture = null;
      this.dropPrevious(screen);
      screen.material.map = null;
      screen.material.color.setScalar(0);
      screen.material.needsUpdate = true;
      this.requestRender();
      return;
    }
    if (screen.texture && screen.rotated !== snapshotRotated) {
      this.dropPrevious(screen);
      screen.previous = { texture: screen.texture, rotated: screen.rotated };
    } else {
      screen.texture?.dispose();
    }
    const texture = new THREE.CanvasTexture(snapshot);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    screen.texture = texture;
    screen.rotated = snapshotRotated;
    screen.pixel.value.set(1 / snapshot.width, 1 / snapshot.height);
    const hadMap = screen.material.map !== null;
    screen.material.map = texture;
    if (!hadMap) screen.material.needsUpdate = true;
    this.update();
  }

  private dropPrevious(screen: ScreenState): void {
    screen.previous?.texture.dispose();
    screen.previous = null;
    screen.map2.value = null;
    screen.mix.value = 0;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameRequest);
    window.clearTimeout(this.frameFallback);
    cancelAnimationFrame(this.settleFrame);
    window.clearTimeout(this.settleTimer);
    cancelAnimationFrame(this.turnFrame);
    window.clearTimeout(this.turnTimer);
    this.onTurnEnd = null;
    this.onTurnFrame = null;
    this.phone.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => m.dispose());
    });
    this.screens.inner.texture?.dispose();
    this.screens.outer.texture?.dispose();
    this.screens.inner.previous?.texture.dispose();
    this.screens.outer.previous?.texture.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  private update(drawNow = this.live): void {
    // Flat down to DUO_INNER_FROM the phone folds like a book in your hands: the hinge stays in the
    // middle and both halves come towards you equally. Below that it flips over to the shut phone:
    // the resting half lies flat again, the cover lands on top, and the view centres on it.
    const handFold = ((DUO_MAX_ANGLE - Math.max(this.angle, DUO_INNER_FROM)) / DUO_MAX_ANGLE) * Math.PI;
    const flip = THREE.MathUtils.smoothstep(DUO_INNER_FROM - this.angle, 0, DUO_INNER_FROM - DUO_SHUT_BY);
    const fold = THREE.MathUtils.lerp(handFold, Math.PI, flip);
    const spin = THREE.MathUtils.lerp(handFold / 2, 0, flip);
    const centerX = CLOSED_CENTER_X * flip;
    this.bend.value = fold;
    // (Eased, so the picture glides onto the glass rather than snapping.)
    const lifted = 1 - THREE.MathUtils.smoothstep(this.settle, 0, 1);
    this.pictureFold.value = (handFold / HAND_FOLD_MAX) * PICTURE_FOLD_MAX * lifted;
    // The phone turns about the middle of the view, anticlockwise.
    const quarter = (this.turn * Math.PI) / 2;
    const [cos, sin] = quarterTurn(this.turn);
    this.phone.rotation.z = quarter;
    this.pivot.rotation.y = -spin;
    const target = new THREE.Vector3(centerX * cos, centerX * sin, HINGE_Z);
    const reach = EYE_DISTANCE - HINGE_Z;
    this.camera.position.copy(target).add(new THREE.Vector3(0, 0, reach));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(target);
    // During a turn the page zoom is already the new orientation's; the phone is drawn larger or
    // smaller to make up the difference, and glides to its new size as it turns.
    const zoom = this.stageScale > 0 ? this.drawnScale / this.stageScale : 1;
    if (this.camera.zoom !== zoom) {
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
    }
    // Each display shows the picture taken for the orientation the phone is nearest to. Around the
    // middle of a turn it fades from one picture to the other, and both are stretched to one shared
    // shape that changes gradually from the old orientation's to the new one's (as a real phone's
    // screen does when it is rotated), so the screen stays one clean rectangle throughout.
    for (const [kind, screen] of Object.entries(this.screens) as [ScreenKind, ScreenState][]) {
      // During a 'live' turn the real screen is shown over the glass, which is left black.
      screen.material.color.setScalar(this.live || !screen.material.map ? 0 : 1);
      // A picture is upright as you look at it when the phone is the way up it was taken for; the
      // shut phone's picture can be a quarter turn behind the phone (see duoOuterLag).
      const upright = kind === 'outer' ? this.turn - this.outerLag : this.turn;
      screen.turn.value.set(...quarterTurn(upright));
      const base = screen.frame.value;
      const width = screen.rotated ? base.w : base.z;
      const height = screen.rotated ? base.z : base.w;
      screen.size.value.set(width, height);
      const previous = screen.previous;
      if (!previous) continue;
      // How far the phone is (in quarter turns) from an orientation the main picture was taken for.
      const off = wrap(upright - (screen.rotated ? 1 : 0), 2);
      const away = Math.min(off, 2 - off);
      if (!this.turning && away === 0) {
        this.dropPrevious(screen);
        continue;
      }
      // (The other picture was taken a quarter turn round, so its shape is this one's on its side.)
      screen.size.value.set(THREE.MathUtils.lerp(width, height, away), THREE.MathUtils.lerp(height, width, away));
      screen.size2.value.copy(screen.size.value);
      screen.map2.value = previous.texture;
      screen.mix.value = THREE.MathUtils.smoothstep(away, TURN_FADE_FROM, TURN_FADE_TO);
    }
    // The screen content is projected from the straight-on viewpoint, in the phone's own frame
    // (not from the turned view), so the picture behaves the same however the phone is held.
    this.eye.value.set(centerX, 0, EYE_DISTANCE);
    if (drawNow) this.draw();
    else this.requestRender();
  }

  // Draws straight away, so the model is in step with what the page shows in the same frame.
  private draw(): void {
    cancelAnimationFrame(this.frameRequest);
    window.clearTimeout(this.frameFallback);
    this.frameRequest = 0;
    if (!this.disposed) this.renderer.render(this.scene, this.camera);
  }

  private requestRender(): void {
    if (this.disposed || this.frameRequest) return;
    const draw = () => this.draw();
    // Browsers pause animation frames in a hidden tab (even one already asked for), so a timer
    // stands by to draw anyway; otherwise the picture could stop updating for good.
    this.frameRequest = requestAnimationFrame(draw);
    this.frameFallback = window.setTimeout(draw, FRAME_FALLBACK_MS);
  }
}
