// Loads skydome.wasm (the firmware's C++ core, built for WebAssembly) and wraps it.
// Works in a browser, a worker and Node. It imports nothing, so a page can serve it as-is.
// The module gets its maths from JavaScript's Math.

const MATH = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos,
  atan2: Math.atan2, exp: Math.exp, pow: Math.pow,
  fmod: (a, b) => a % b,
  lround: x => (x < 0 ? -Math.round(-x) : Math.round(x)),  // C rounds halves away from zero
}

export const DEFAULT_SETTINGS = Object.freeze({
  kappa: 1, gamma: 2.5, toleranceDuv: 0.004, fullPowerElevation: 30, budgetMilliamps: 20000, latitude: 29.1,
})

// The LED groups, in the order of mean, peak and levels.
export const GROUP_NAMES = Object.freeze(['cool 5000 K', 'warm 2900 K', 'ember 1800 K', 'amber', 'red', 'green', 'blue'])

const isBytes = x => x instanceof ArrayBuffer || ArrayBuffer.isView(x)
const bytesOf = async source => (isBytes(source) ? source : (await fetch(source)).arrayBuffer())

// faces: [{ c: [az, el], v: [[az, el] x 3] }] -> 8 numbers per face
const faceNumbers = faces => faces.flatMap(({ c, v }) => [...c, ...v.flat()])

// Reads gt_sample's block (see wasm/api.cpp) into named fields.
const readSample = (o, n, G) => {
  const at = 8 + 2 * G + 5
  return {
    h: o[0], el: o[1], az: o[2], sun: o[3], mA: o[4], lm: o[5], lit: o[6], sunFace: o[7],
    mean: Array.from(o.subarray(8, 8 + G)),
    peak: Array.from(o.subarray(8 + G, 8 + 2 * G)),
    disc: Array.from(o.subarray(8 + 2 * G, at)),
    rgb: Float64Array.from(o.subarray(at, at + 3 * n)),
    levels: Float64Array.from(o.subarray(at + 3 * n, at + 3 * n + G * n)),
  }
}

// source: a URL of skydome.wasm, or its bytes.
export const loadSkydome = async source => {
  const { instance } = await WebAssembly.instantiate(await bytesOf(source), { env: MATH })
  const x = instance.exports
  x.__wasm_call_ctors()
  const groups = x.gt_groups()
  const maxFaces = x.gt_max_faces()
  const f64 = (ptr, n) => new Float64Array(x.memory.buffer, ptr, n)
  let faceCount = 0

  return {
    groups,
    maxFaces,
    setFaces(faces) {
      const numbers = faceNumbers(faces.slice(0, maxFaces))
      f64(x.gt_input(), numbers.length).set(numbers)
      x.gt_set_faces(faces.length)
      faceCount = Math.min(faces.length, maxFaces)
    },
    setSettings(settings = {}) {
      const s = { ...DEFAULT_SETTINGS, ...settings }
      x.gt_set_settings(s.kappa, s.gamma, s.toleranceDuv, s.fullPowerElevation, s.budgetMilliamps, s.latitude)
    },
    fullLumens: () => x.gt_full_lumens(),
    // One moment: day of year, minutes after midnight (solar time).
    sample(day, minutes) {
      const n = faceCount
      return readSample(f64(x.gt_sample(day, minutes), 8 + 2 * groups + 5 + n * (3 + groups)), n, groups)
    },
  }
}
