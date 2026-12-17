/* @ts-self-types="./psyclone_wasm.d.ts" */

/**
 * Emit one record into the core's ring, so a test can prove the drain end to end.
 *
 * Named `__test_` per `10` §8.1's convention, exactly as [`__test_panic`] is: the point
 * of the prefix is that a grep for the shipped surface excludes it.
 * @param {string} level
 * @param {string} scope
 * @param {string} msg
 */
export function __test_log(level, scope, msg) {
    const ptr0 = passStringToWasm0(level, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(scope, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passStringToWasm0(msg, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len2 = WASM_VECTOR_LEN;
    wasm.__test_log(ptr0, len0, ptr1, len1, ptr2, len2);
}

/**
 * Force a panic, to prove ADR-021 rule 1 end to end.
 *
 * `10` §8.1 requires a test named `panic_poisons_and_recovers`, and it cannot exist
 * without a way to make the core panic on demand. Named `__test_` exactly as `10` §8.1
 * writes it, so the grep in that section finds this.
 * @returns {string}
 */
export function __test_panic() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.__test_panic();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * **`03` §6.5 part 1.** The current memory epoch.
 *
 * "Bumped on every `WebAssembly.Memory.grow()`. Any view created at an older epoch is
 * poison." `TileLeaseManager` validates this on every access in debug builds and on
 * every `release()` in release builds.
 * @returns {number}
 */
export function memory_epoch() {
    const ret = wasm.memory_epoch();
    return ret >>> 0;
}

/**
 * Artboard ops on the live DocTree — **P6-15**.
 *
 * Coarse JSON batch (Spine Rule 3), not per-layer chatter.
 *
 * Request:
 * ```json
 * { "op": "autoNest"|"setMembership"|"list"|"new"|"delete"|"setBounds"|
 *         "seed"|"clear"|"reparent"|"rename",
 *   "layerId"?: string, "artboardId"?: string | null,
 *   "x"?: number, "y"?: number, "width"?: number, "height"?: number,
 *   "name"?: string, "cx"?: number, "cy"?: number,
 *   "boards"?: SeedBoard[], "membership"?: { [layerId]: artboardId },
 *   "activeId"?: string }
 * ```
 * Response (ok): op-specific object, e.g. `{ "artboardId": "ab-1" }` or board list.
 * @param {string} request_json
 * @returns {string}
 */
export function psy_artboard_op(request_json) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(request_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.psy_artboard_op(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * `08` §B.4.5's session-cumulative boundary-crossing counter for this instance.
 *
 * The returned figure **includes this call**, because reading the counter is itself a
 * crossing and pretending otherwise would make the number wrong in the direction that
 * flatters us.
 * @returns {number}
 */
export function psy_crossings() {
    const ret = wasm.psy_crossings();
    return ret >>> 0;
}

/**
 * Open a lease. **`03` §6.5 part 2**: the core cannot grow memory while a lease is
 * outstanding.
 *
 * Returns the epoch the lease was minted at, which is what the view records.
 * @returns {number}
 */
export function psy_lease_open() {
    const ret = wasm.psy_lease_open();
    return ret >>> 0;
}

/**
 * Release a lease. Idempotent below zero — a double release is a client bug that must
 * not become an underflow panic.
 */
export function psy_lease_release() {
    wasm.psy_lease_release();
}

/**
 * **`03` §14.1's drain.** Take everything in the core's log ring as a JSON array.
 *
 * Called by `packages/core-bindings/src/log.ts` on ADR-022's 250 ms timer — one
 * crossing per drain regardless of how many records it carries. Oldest first, so the
 * host can merge into a chronological stream without re-sorting.
 * @returns {string}
 */
export function psy_log_drain() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.psy_log_drain();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * How many records are waiting to be drained. HUD affordance.
 * @returns {number}
 */
export function psy_log_pending() {
    const ret = wasm.psy_log_pending();
    return ret >>> 0;
}

/**
 * Set the core's log threshold (ADR-022: settable at runtime, no restart).
 *
 * Takes one of `trace` / `debug` / `info` / `warn` / `error`.
 *
 * # Errors
 *
 * `UnsupportedFeature` for an unknown level name — a typo in a diagnostics panel is an
 * error value, never a panic (ADR-021).
 * @param {string} level
 * @returns {string}
 */
export function psy_log_set_level(level) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(level, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.psy_log_set_level(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * How many leases are open. Exported for the regression test in `10` §8.2 and for the
 * perf HUD.
 * @returns {number}
 */
export function psy_open_lease_count() {
    const ret = wasm.psy_open_lease_count();
    return ret >>> 0;
}

/**
 * Resize / (re)create the paint workspace to match the shell document.
 * @param {number} width
 * @param {number} height
 * @returns {string}
 */
export function psy_paint_ensure(width, height) {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.psy_paint_ensure(width, height);
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Drain up to `max_frames` of the core's ring, newest first, as JSON.
 *
 * The HUD (`03` §14.2), `Help > Export Performance Trace` and ADR-022's diagnostic
 * bundle. **Not** a per-frame call: the ring is 600 frames and this allocates.
 * @param {number} max_frames
 * @returns {string}
 */
export function psy_perf_drain(max_frames) {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.psy_perf_drain(max_frames);
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * **One crossing per frame.** Close the core's open frame and open the next.
 *
 * `08` §B.4.1 has both languages writing the same record; this is the seam. The
 * TypeScript recorder owns the frame timeline — it is the side with
 * `requestAnimationFrame` and `performance.now()` — and calls this once at the top of
 * each frame to (a) close the frame that just ended and get the core's counters for it,
 * and (b) open the new one so that crossings and phases recorded inside wasm during
 * this frame land in the right slot.
 *
 * **One call, not two, and not one per phase.** Spine Rule 3: a per-phase call into
 * wasm would be exactly the chatter the rule forbids, and would spend `08` §B.4.5's
 * 32-crossing budget on measuring the 32-crossing budget.
 *
 * Returns the closed [`FrameRecord`](psyclone_protocol::FrameRecord) as JSON, or a
 * `null` value on the first call of a session, when there is nothing to close.
 * @param {number} frame_id
 * @param {number} begin_us
 * @param {number} present_us
 * @returns {string}
 */
export function psy_perf_frame(frame_id, begin_us, present_us) {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.psy_perf_frame(frame_id, begin_us, present_us);
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Reset the core's frame ring. Tests, and `Help > Reset counters`.
 */
export function psy_perf_reset() {
    wasm.psy_perf_reset();
}

/**
 * Play a recorded Action JSON against the live DocTree + optional paint host — **P6-02**.
 *
 * Request: Action serialised as `{ "name", "steps": [{ "commandId", "params", "enabled", "modal" }] }`.
 * Pixel-backed steps (`applyFilter`, `paintStroke`, `galleryFilter`, `liquifyCommit`) run on
 * the paint workspace when present; structural steps always mutate DOC.
 * @param {string} action_json
 * @returns {string}
 */
export function psy_play_action(action_json) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(action_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.psy_play_action(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * `03` §6.7 — the version this build speaks, as `{"major":n,"minor":n}`.
 * @returns {string}
 */
export function psy_protocol_version() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.psy_protocol_version();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Answer a [`Query`] (`03` §6.1: queries are separate, asynchronous and never mutate).
 *
 * Takes and returns JSON. `03` §6.1's rule that the boundary is coarse means the cost
 * of a string encode per *batch* is irrelevant; it is per-*object* chatter that is
 * forbidden. When profiling says otherwise, the replacement is a binary codec behind
 * this same signature — not a finer-grained API.
 * @param {string} request_json
 * @returns {string}
 */
export function psy_query(request_json) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(request_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.psy_query(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * Font fallback itemize — **P3-16** / `06` §4.12.
 *
 * Request: `{ "text": string, "requestedFamily"?: string }`.
 * Response: `FallbackResolve` JSON (original family preserved; runs with substitutions).
 * @param {string} request_json
 * @returns {string}
 */
export function psy_resolve_fallback(request_json) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(request_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.psy_resolve_fallback(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * Write a recognisable pattern into the scratch arena so a test can tell a live view
 * from a detached one. Deterministic — CLAUDE.md §10 forbids `Math.random()`-style
 * non-reproducibility anywhere a result must be reproducible.
 * @param {number} seed
 */
export function psy_scratch_fill(seed) {
    wasm.psy_scratch_fill(seed);
}

/**
 * Grow the scratch arena to at least `bytes`, bumping the epoch if the backing
 * allocation moved.
 *
 * **This is the one place that grows the heap** (`03` §6.5 part 1), and it is the one
 * place that increments [`memory_epoch`].
 *
 * # Errors
 *
 * `BudgetExceeded` with `would_grow: 1` in the context while any lease is open —
 * `03` §6.5 part 2's `WouldGrow`. The caller drains its leases and retries at the next
 * safepoint. ADR-021: this is an expected error value, never a panic.
 * @param {number} bytes
 * @returns {string}
 */
export function psy_scratch_reserve(bytes) {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.psy_scratch_reserve(bytes);
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Shape text with optional OpenType face bytes — **P3-15**.
 *
 * Request JSON: `{ "text": string, "fontSize": number, "fontB64"?: string, "faceIndex"?: number }`.
 * When `fontB64` is missing or invalid, returns stub half-em advances (same as core
 * without a face). Response is a wire `Result` of a serialised [`GlyphRun`].
 *
 * Coarse batch: one font blob + whole string, not per-glyph chatter (Spine Rule 3).
 * @param {string} request_json
 * @returns {string}
 */
export function psy_shape_text(request_json) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(request_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.psy_shape_text(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * Apply a [`CommandBatch`] (`03` §6.3). All of it or none of it.
 * @param {string} batch_json
 * @returns {string}
 */
export function psy_submit(batch_json) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(batch_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.psy_submit(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * The banner `09` §4's demo script points at: `core 0.1.0 (wasm32-unknown-unknown)`.
 *
 * Returned as a bare string rather than a `WireResult` because it cannot fail and
 * because the loader needs something to show before the protocol handshake completes.
 * @returns {string}
 */
export function psy_version_banner() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.psy_version_banner();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Length of the scratch arena in bytes.
 * @returns {number}
 */
export function scratch_len() {
    const ret = wasm.scratch_len();
    return ret >>> 0;
}

/**
 * Byte offset of the scratch arena within the linear memory.
 * @returns {number}
 */
export function scratch_ptr() {
    const ret = wasm.scratch_ptr();
    return ret >>> 0;
}

/**
 * Called once by the loader. Installs the clock, the `tracing` bridge and the panic
 * hook that routes a panic into the structured log rather than an opaque `unreachable`.
 */
export function start() {
    wasm.start();
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_now_add1bcd2c63de7cc: function() {
            const ret = performance.now();
            return ret;
        },
        __wbg_onCoreLogBatch_c4fe4c4229f38ca7: function(arg0, arg1) {
            __psyclone.onCoreLogBatch(getStringFromWasm0(arg0, arg1));
        },
        __wbg_onCorePanic_3d2db64a615f069c: function(arg0, arg1) {
            __psyclone.onCorePanic(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./psyclone_wasm_bg.js": import0,
    };
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = module.ok && expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('psyclone_wasm_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
