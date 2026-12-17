/**
 * Atlas allocator — **P1-11**, Spine **A1** rule 4, ADR-013, `05` §8.1 / §13.
 *
 * GPU work batches over **fixed 512×512** atlas pages. Storage `tileSize` is a
 * per-`TileStore` field (64/128/256/512); one page holds `(512 / tileSize)²`
 * storage tiles — **never** hard-code "4×4".
 *
 * The GPU never sees a storage tile: upload packs tiles into pages; composite
 * walks pages. Residency is LRU by frame stamp; eviction drops the GPU page
 * (rebuildable from the TileStore — `05` §9.4).
 */

import { ATLAS_PAGE_SIZE } from '../constants.js';

/** Stable key for one atlas page in document space at a mip level. */
export interface AtlasPageKey {
  readonly layerId: string;
  readonly level: number;
  /** Page column in page units (document_x / ATLAS_PAGE_SIZE). */
  readonly pageX: number;
  /** Page row in page units. */
  readonly pageY: number;
}

/** One allocated GPU page. */
export interface AtlasPage {
  readonly key: AtlasPageKey;
  readonly textureId: number;
  /** Document-space origin of the page (top-left), level-0 coords scaled by 2^level. */
  readonly originX: number;
  readonly originY: number;
  lastUsedFrame: number;
  dirty: boolean;
}

/** Slot of a storage tile inside a page. */
export interface AtlasSlot {
  readonly page: AtlasPageKey;
  /** Pixel offset within the page. */
  readonly offsetX: number;
  readonly offsetY: number;
  readonly tileSize: number;
}

/** Currently resident page set. */
export interface AtlasResident {
  readonly pages: readonly AtlasPage[];
  readonly byteEstimate: number;
}

export interface AtlasStats {
  readonly pageCount: number;
  readonly capacity: number;
  readonly evictions: number;
  readonly uploads: number;
  readonly tileSize: number;
  readonly tilesPerEdge: number;
}

/**
 * How many storage tiles fit along one edge of a 512 page.
 * @throws if tileSize does not divide 512 or is outside the permitted set.
 */
export function tilesPerPageEdge(tileSize: number): number {
  assertPermittedTileSize(tileSize);
  return ATLAS_PAGE_SIZE / tileSize;
}

/** Total storage tiles per atlas page. */
export function tilesPerPage(tileSize: number): number {
  const e = tilesPerPageEdge(tileSize);
  return e * e;
}

/** Document-space origin of the page containing (docX, docY) at level 0. */
export function pageOrigin(docX: number, docY: number): { x: number; y: number } {
  const x = Math.floor(docX / ATLAS_PAGE_SIZE) * ATLAS_PAGE_SIZE;
  const y = Math.floor(docY / ATLAS_PAGE_SIZE) * ATLAS_PAGE_SIZE;
  return { x, y };
}

/** Page key for a document point. */
export function tileToPageKey(
  layerId: string,
  level: number,
  docX: number,
  docY: number,
): AtlasPageKey {
  const scale = 1 << level;
  const sx = Math.floor(docX / scale);
  const sy = Math.floor(docY / scale);
  return {
    layerId,
    level,
    pageX: Math.floor(sx / ATLAS_PAGE_SIZE),
    pageY: Math.floor(sy / ATLAS_PAGE_SIZE),
  };
}

function keyId(k: AtlasPageKey): string {
  return `${k.layerId}|${k.level}|${k.pageX}|${k.pageY}`;
}

function assertPermittedTileSize(tileSize: number): void {
  if (tileSize !== 64 && tileSize !== 128 && tileSize !== 256 && tileSize !== 512) {
    throw new Error(`tileSize must be 64/128/256/512 (Spine A1); got ${tileSize}`);
  }
  if (ATLAS_PAGE_SIZE % tileSize !== 0) {
    throw new Error(`tileSize ${tileSize} does not divide ATLAS_PAGE_SIZE`);
  }
}

/**
 * CPU-side residency tracker for atlas pages.
 *
 * Does not own GPU resources — callers pass a `createPage` / `destroyPage`
 * hook so WebGPU and WebGL2 can allocate real textures.
 */
export class AtlasAllocator {
  readonly tileSize: number;
  readonly tilesPerEdge: number;
  readonly capacity: number;
  #pages = new Map<string, AtlasPage>();
  #frame = 0;
  #evictions = 0;
  #uploads = 0;
  #nextTexId = 1;
  #bytesPerPage: number;

  /**
   * @param tileSize — from the owning TileStore (never hard-code 128).
   * @param capacity — max resident pages (budget-driven; desktop default ~256).
   * @param bytesPerPage — e.g. 512² × 8 for RGBA16F.
   */
  constructor(
    tileSize: number,
    capacity = 256,
    bytesPerPage = ATLAS_PAGE_SIZE * ATLAS_PAGE_SIZE * 8,
  ) {
    assertPermittedTileSize(tileSize);
    this.tileSize = tileSize;
    this.tilesPerEdge = tilesPerPageEdge(tileSize);
    this.capacity = capacity;
    this.#bytesPerPage = bytesPerPage;
  }

  /** Advance the frame clock (call once per present). */
  beginFrame(frame: number): void {
    this.#frame = frame;
  }

  /** Ensure a page is resident; may evict LRU. Marks dirty on first insert. */
  acquire(key: AtlasPageKey): AtlasPage {
    const id = keyId(key);
    const hit = this.#pages.get(id);
    if (hit) {
      hit.lastUsedFrame = this.#frame;
      return hit;
    }
    while (this.#pages.size >= this.capacity) {
      this.#evictLru();
    }
    const page: AtlasPage = {
      key,
      textureId: this.#nextTexId++,
      originX: key.pageX * ATLAS_PAGE_SIZE * (1 << key.level),
      originY: key.pageY * ATLAS_PAGE_SIZE * (1 << key.level),
      lastUsedFrame: this.#frame,
      dirty: true,
    };
    this.#pages.set(id, page);
    this.#uploads += 1;
    return page;
  }

  /** Mark page dirty (tile store wrote). */
  markDirty(key: AtlasPageKey): void {
    const p = this.#pages.get(keyId(key));
    if (p) p.dirty = true;
  }

  /** Clear dirty after GPU upload. */
  clearDirty(key: AtlasPageKey): void {
    const p = this.#pages.get(keyId(key));
    if (p) p.dirty = false;
  }

  /** Drop one page if present. */
  release(key: AtlasPageKey): void {
    this.#pages.delete(keyId(key));
  }

  /** Drop everything (context loss). */
  clear(): void {
    this.#pages.clear();
  }

  /** Slot for a storage-tile coordinate (tile indices, not document px). */
  slotForTile(key: AtlasPageKey, tileCol: number, tileRow: number): AtlasSlot {
    const localCol = ((tileCol % this.tilesPerEdge) + this.tilesPerEdge) % this.tilesPerEdge;
    const localRow = ((tileRow % this.tilesPerEdge) + this.tilesPerEdge) % this.tilesPerEdge;
    return {
      page: key,
      offsetX: localCol * this.tileSize,
      offsetY: localRow * this.tileSize,
      tileSize: this.tileSize,
    };
  }

  get(key: AtlasPageKey): AtlasPage | undefined {
    return this.#pages.get(keyId(key));
  }

  resident(): AtlasResident {
    const pages = [...this.#pages.values()];
    return {
      pages,
      byteEstimate: pages.length * this.#bytesPerPage,
    };
  }

  stats(): AtlasStats {
    return {
      pageCount: this.#pages.size,
      capacity: this.capacity,
      evictions: this.#evictions,
      uploads: this.#uploads,
      tileSize: this.tileSize,
      tilesPerEdge: this.tilesPerEdge,
    };
  }

  #evictLru(): void {
    let oldest: AtlasPage | undefined;
    let oldestId: string | undefined;
    for (const [id, p] of this.#pages) {
      if (!oldest || p.lastUsedFrame < oldest.lastUsedFrame) {
        oldest = p;
        oldestId = id;
      }
    }
    if (oldestId !== undefined) {
      this.#pages.delete(oldestId);
      this.#evictions += 1;
    }
  }
}
