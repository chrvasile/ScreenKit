// three.js ships these USD building blocks without type declarations; these cover what
// loadDuoModel.ts uses.
declare module 'three/addons/loaders/usd/USDCParser.js' {
  export type UsdSpec = { specType?: number; fields?: Record<string, unknown> };
  export type UsdLayer = { specsByPath: Record<string, UsdSpec> };
  export class USDCParser {
    parseData(buffer: ArrayBuffer): UsdLayer;
  }
}

declare module 'three/addons/loaders/usd/USDComposer.js' {
  import type { Group, LoadingManager } from 'three';
  import type { UsdLayer } from 'three/addons/loaders/usd/USDCParser.js';
  export class USDComposer {
    constructor(manager?: LoadingManager | null);
    texturePromises: Promise<unknown>[];
    compose(
      layer: UsdLayer,
      assets?: Record<string, Uint8Array | UsdLayer>,
      variantSelections?: Record<string, string>,
      basePath?: string,
    ): Group;
  }
}
