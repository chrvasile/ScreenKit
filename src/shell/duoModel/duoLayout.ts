// Measurements of Apple's iPhone Duo model, and where its displays land on screen. Kept free of the
// 3D engine so the phone frame can lay out the live screen without loading it.
// (Figures from the MIT-licensed "iPhone Duo · Fold Preview" study, github.com/chuspeeism/iphone-duo.)

// Model geometry (from the reference study; measured on Apple's model).
export const MODEL_Y_OFFSET = -5.8974;
export const HINGE_Z = 0.275454;
export const INNER_PLANE_Z = 0.24948;
export const OUTER_PLANE_Z = 0.825538;
export const EYE_DISTANCE = 70; // a long lens: keeps the cover from looming as it swings towards you
/** The inner display: x, y, width, height on the open phone. */
export const INNER_FRAME = { x: -7.89935, y: 0.34562 + MODEL_Y_OFFSET, width: 15.7987, height: 11.1035 };
/** The outer display once the phone is shut (it sits closer to you than the inner one). */
export const OUTER_FRAME = { x: 0.23396, y: 0.27173 + MODEL_Y_OFFSET, width: 7.73936, height: 11.2513 };
export const OUTER_SCALE = (EYE_DISTANCE - INNER_PLANE_Z) / (EYE_DISTANCE - OUTER_PLANE_Z);
/** Where the shut phone's body is centred (the open phone is centred on the hinge, x = 0). */
export const CLOSED_CENTER_X = 3.95;

export type ScreenKind = 'inner' | 'outer';

/** A rectangle on the canvas, in points from its top-left corner. */
export type ScreenRect = { left: number; top: number; width: number; height: number };

/** Points per model unit that make the open inner display `longSide` points long. */
export const duoPixelsPerUnit = (longSide: number) => longSide / INNER_FRAME.width;

/**
 * Where a display sits on the canvas when the phone is at rest (inner: flat open; outer: shut),
 * so the live screen can be laid exactly over the model's. `turns` is the number of quarter turns
 * anticlockwise the phone has been turned (0–3).
 */
export const duoRestRect = (
  kind: ScreenKind,
  turns: number,
  canvasWidth: number,
  canvasHeight: number,
  pixelsPerUnit: number,
): ScreenRect => {
  const frame = kind === 'inner' ? INNER_FRAME : OUTER_FRAME;
  const scale = pixelsPerUnit * (kind === 'inner' ? 1 : OUTER_SCALE);
  const centerX = kind === 'inner' ? 0 : CLOSED_CENTER_X;
  // Unturned, relative to the canvas centre (x right, y down).
  let left = (frame.x - centerX) * scale;
  let top = -(frame.y + frame.height) * scale;
  let width = frame.width * scale;
  let height = frame.height * scale;
  // Each quarter turn anticlockwise about the centre takes (x, y) to (y, -x).
  for (let turn = 0; turn < (((turns % 4) + 4) % 4); turn++) {
    [left, top, width, height] = [top, -(left + width), height, width];
  }
  return { left: canvasWidth / 2 + left, top: canvasHeight / 2 + top, width, height };
};

/**
 * How far the shut phone's screen content lags behind the phone, in quarter turns. Like every
 * iPhone, the shut Duo will not show its screen upside-down: turned that way (two quarter turns),
 * it keeps the sideways layout it had a quarter turn earlier, so the content is one turn behind.
 * (Measured in Xcode's iPhone Duo simulator; the open phone's inner screen works all four ways.)
 */
export const duoOuterLag = (turns: number): number => ((((Math.round(turns) % 4) + 4) % 4) === 2 ? 1 : 0);

/** The number of quarter turns at which a display's content is upright on its glass. */
export const duoContentTurns = (kind: ScreenKind, turns: number): number =>
  kind === 'outer' ? turns - duoOuterLag(turns) : turns;

// A point turned anticlockwise about the origin by a number of quarter turns (x right, y down).
const spin = (quarters: number, x: number, y: number): [number, number] => {
  const whole = Number.isInteger(quarters) ? (((quarters % 4) + 4) % 4) : -1;
  const cos = whole === 0 ? 1 : whole === 2 ? -1 : whole >= 0 ? 0 : Math.cos((quarters * Math.PI) / 2);
  const sin = whole === 1 ? 1 : whole === 3 ? -1 : whole >= 0 ? 0 : Math.sin((quarters * Math.PI) / 2);
  return [x * cos + y * sin, -x * sin + y * cos];
};
const tidy = (value: number) => Math.round(value * 1000) / 1000;

/** A display's glass on the unturned phone at rest: its middle (from the canvas centre) and size. */
export const duoGlass = (kind: ScreenKind, pixelsPerUnit: number) => {
  const rect = duoRestRect(kind, 0, 0, 0, pixelsPerUnit);
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height };
};

/** How many stage points one point of content covers, for content that is upright at `contentTurns`. */
export const duoContentFit = (kind: ScreenKind, contentTurns: number, contentWidth: number, pixelsPerUnit: number) => {
  const glass = duoGlass(kind, pixelsPerUnit);
  return (Math.abs(Math.round(contentTurns)) % 2 === 0 ? glass.width : glass.height) / contentWidth;
};

export type LivePlacement = {
  /** CSS transform for the phone box (its origin and its position both the stage's top-left corner). */
  transform: string;
  /** The glass as a CSS clip-path, in the phone box's own coordinates. */
  clipPath: string;
  /** Where a spot fixed to the glass falls, in the screen's own coordinates (see `spot`). */
  spot: { x: number; y: number } | null;
};

/**
 * Where the live screen goes so that it lies on the model's glass, at rest and at every moment of
 * a turn. The phone (and its glass) is turned `turn` quarter turns anticlockwise; the content is
 * the way up it would be at rest at `contentTurns`. On a real phone that is being rotated the two
 * differ on the way round: the content stays upright as you look at it while the glass turns under
 * it, and its shape changes gradually from the old orientation's to the new one's.
 */
export const duoLivePlacement = (options: {
  kind: ScreenKind;
  turn: number;
  contentTurns: number;
  /** How much larger or smaller than at rest the model is drawn (during a turn). */
  zoom: number;
  /** The content's size, in its own points, and how many stage points each covers. */
  width: number;
  height: number;
  fit: number;
  /** The transparent border round the screen inside the phone box (points of content). */
  bezel: number;
  /** The glass's corner radii on the unturned phone (top-left, then clockwise), in stage points. */
  radii: readonly [number, number, number, number];
  /** A spot on the glass of the unturned phone, from its middle (stage points), e.g. the camera. */
  spot?: { x: number; y: number };
  /** The canvas centre, in the stage. */
  centerX: number;
  centerY: number;
  pixelsPerUnit: number;
}): LivePlacement => {
  const { kind, turn, contentTurns, zoom, width, height, fit, bezel, radii, centerX, centerY } = options;
  const glass = duoGlass(kind, options.pixelsPerUnit);
  const [glassX, glassY] = spin(turn, glass.x * zoom, glass.y * zoom);
  const scale = zoom * fit;
  const boxWidth = width + bezel * 2;
  const boxHeight = height + bezel * 2;
  // How far the content leans from upright, as you look at it (anticlockwise).
  const lean = turn - contentTurns;
  const [middleX, middleY] = spin(lean, (boxWidth / 2) * scale, (boxHeight / 2) * scale);
  const transform =
    `translate(${tidy(centerX + glassX - middleX)}px, ${tidy(centerY + glassY - middleY)}px) ` +
    `rotate(${tidy(-90 * lean)}deg) scale(${Math.round(scale * 1e5) / 1e5})`;
  // Seen from the content, the glass is turned by the content's own number of turns.
  const halfWidth = glass.width / fit / 2;
  const halfHeight = glass.height / fit / 2;
  const [topLeft, topRight, bottomRight, bottomLeft] = radii.map((radius) => radius / fit) as [number, number, number, number];
  const at = (x: number, y: number) => {
    const [turnedX, turnedY] = spin(contentTurns, x, y);
    return `${tidy(boxWidth / 2 + turnedX)} ${tidy(boxHeight / 2 + turnedY)}`;
  };
  const arc = (radius: number, x: number, y: number) => `A ${tidy(radius)} ${tidy(radius)} 0 0 1 ${at(x, y)}`;
  const clipPath = `path("${[
    `M ${at(-halfWidth + topLeft, -halfHeight)}`,
    `L ${at(halfWidth - topRight, -halfHeight)}`,
    arc(topRight, halfWidth, -halfHeight + topRight),
    `L ${at(halfWidth, halfHeight - bottomRight)}`,
    arc(bottomRight, halfWidth - bottomRight, halfHeight),
    `L ${at(-halfWidth + bottomLeft, halfHeight)}`,
    arc(bottomLeft, -halfWidth, halfHeight - bottomLeft),
    `L ${at(-halfWidth, -halfHeight + topLeft)}`,
    arc(topLeft, -halfWidth + topLeft, -halfHeight),
    'Z',
  ].join(' ')}")`;
  let spot: LivePlacement['spot'] = null;
  if (options.spot) {
    const [spotX, spotY] = spin(contentTurns, options.spot.x / fit, options.spot.y / fit);
    spot = { x: width / 2 + spotX, y: height / 2 + spotY };
  }
  return { transform, clipPath, spot };
};
