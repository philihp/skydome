# Sky dome

The sun and sky LED levels for the sky dome, in one place for the firmware and the web simulator. The firmware is for the dome controller, Rev B and Rev C (WT32-ETH01). Both revisions use the same GPIOs, so one build runs on either. The controller drives a 2V geodesic dome of 40 MBI5043 tiles and shows the same Sonoran sky that the saguaro terrarium follows in Home Assistant.

The design is in the doc "Dome Controller Firmware Design".

The same C++ core runs in two places:

- **The firmware.** ESPHome loads `components/gaitian_dome` from this repository (see `external_components` in `dome-controller.yaml`).
- **The web simulator.** `wasm/build.sh` builds the core into `dist/skydome.wasm`, and `js/skydome.mjs` loads it. The npm package `skydome` holds these two files. CI checks that the committed `dist/skydome.wasm` is built from the source.

## Layout

| Path | Contents |
| --- | --- |
| `dome-controller.yaml` | The ESPHome configuration for the controller |
| `components/gaitian_dome/` | The ESPHome external component. Files that start with `esphome_` are the ESPHome glue. The other files are the pure core, which has no ESP-IDF or ESPHome headers. |
| `test/` | Host tests, including a pin-level simulator of the 595s and the MBI5043 chains |
| `wasm/` | The WebAssembly entry points (`api.cpp`), a small runtime and `build.sh` |
| `js/skydome.mjs` | The JavaScript loader: `loadSkydome(urlOrBytes)` gives `setFaces`, `setSettings`, `fullLumens` and `sample(day, minutes)` |
| `dist/skydome.wasm` | The built core (committed) |
| `tools/dome2v.py` | Makes `dome2v.hpp`: the 40 dome faces and the default tile map |
| `tools/sky_preview.py` | Draws golden images of the sky model |

## The pure core

| File | Does |
| --- | --- |
| `tile_protocol` | Turns a frame or a configuration write into DCLK cycles, then into a stream of line states for SR_DATA, SR_CLK, SR_LATCH, DCLK and LE |
| `sun` | Calculates the saguaro's sun, with the same formula as `packages/saguaro.yaml`: latitude 29.1° N, noon at `sensor.study_daily_heat_peak` |
| `dome2v.hpp` | Holds the face directions and the default map: 5 chains of 8 tiles on CH0 to CH4, each chain starting at the rim |
| `sky` | Gives the light for each tile: all tiles at midday, a gradient at sunset, a twilight glow, and the green flash |
| `mixer` | Turns a target colour into LED group levels with the least current; caps green and blue at 70 % |
| `dome_frame` | Joins the parts above: sun → sky → mix → 16-bit PWM values, with a current budget for the whole dome |

## Build and test on a PC

```
cmake -S . -B build && cmake --build build && ctest --test-dir build
python3 tools/sky_preview.py sky.png 172
npm run build:wasm   # needs clang and wasm-ld; rebuilds dist/skydome.wasm
npm test             # checks dist/skydome.wasm through js/skydome.mjs
```

## Use it from JavaScript

```js
import { loadSkydome } from 'skydome'

const dome = await loadSkydome(new URL('skydome/skydome.wasm', import.meta.url))
dome.setFaces(faces)  // [{ c: [az, el], v: [[az, el] x 3] }]
dome.setSettings({ kappa: 1, gamma: 2.5, budgetMilliamps: 14000 })
const noon = dome.sample(172, 12 * 60)  // levels: PWM per tile per LED group, 0..1
```

Settings that are not given keep their defaults (`DEFAULT_SETTINGS`).

## Hardware

| Board | Revision | Notes |
| --- | --- | --- |
| Dome controller | Rev C (2026-12-09) | On order (NextPCB GE8260447, 5 boards). Upside-down WT32-ETH01 footprint, D-pad moved next to the centre screw, RESET and BOOT buttons on ESP_EN and ESP_IO0. Same GPIOs as Rev B. |
| Tile | Rev E (2026-12-09) | On order (125 tiles). MBI5043 with TOGIALED colour LEDs: 2016 red, blue and green, and a 2835 yellow (TJ-S2835UG2W8TLC9Y-A5). Same channel map, data plugs and power plug as Rev D. |

The LED group table in `color.hpp` uses datasheet values. Measure one lit Rev E tile and put the real values there.

## Install on the controller

1. Copy `dome-controller.yaml` into Home Assistant's `esphome/` folder. ESPHome gets the component from this repository.
2. Flash the first build over USB-serial, with the module off the board. UART0's pins are used for SR_LATCH and fan 2, so the controller has no serial console.
3. After that, use OTA updates. The logs come over the network.

## Things to measure at bring-up

- The five tile lines on a scope. Look for ringing on SR_CLK, which runs about 190 mm with no termination.
- The tile GCLK frequency. The RC oscillator is 2.2 kΩ and 100 pF, so expect about 5 MHz.
- The LED group chromaticity and lumens for one lit tile. Put these into `kGroupTable` in `color.hpp`.
- The Ethernet error counters. If they climb, remove R40. FLASH then stops working, but OTA still works.
