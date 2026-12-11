// Colour helpers and the tile's LED groups.
#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace gaitian {

struct Xy {
  double x, y;
};

struct Xyz {
  double X, Y, Z;
};

inline Xyz to_xyz(Xy c, double Y) { return {c.x * Y / c.y, Y, (1 - c.x - c.y) * Y / c.y}; }
inline Xy to_xy(Xyz c) {
  const double s = c.X + c.Y + c.Z;
  return s > 0 ? Xy{c.X / s, c.Y / s} : Xy{0.3127, 0.3290};
}

// Chromaticity of a blackbody (Planckian locus), 1667 K to 25000 K
// (Kim et al. cubic spline approximation).
Xy planck_xy(double kelvin);

// Linear sRGB (0..1, not clipped) of a colour, for previews only.
std::array<double, 3> to_linear_srgb(Xyz c);

// ---- The tile's LED groups ---------------------------------------------------
//
// Each group is one or more LEDs of the same kind on one tile. The mixer works
// on groups; the frame builder spreads a group's level over its MBI5043 outputs.
enum Group : std::uint8_t { kCool, kWarm, kEmber, kAmber, kRed, kGreen, kBlue, kGroups };

struct GroupInfo {
  const char* name;
  Xy xy;                 // chromaticity at full current
  double lumens;         // light from the whole group at full current (all its LEDs)
  double milliamps;      // current of the whole group at full PWM
  double cap;            // highest PWM fraction allowed (heat)
  std::array<std::int8_t, 5> outputs;  // MBI5043 outputs, -1 = unused slot
};

// Starting values from datasheets and typical parts. They are calibration
// data: measure one lit tile per group and replace them (see the design doc).
// R-EXT 360 ohm sets about 39 mA per output.
constexpr std::array<GroupInfo, kGroups> kGroupTable = {{
    {"cool 5000 K", {0.3447, 0.3553}, 5 * 17.0, 5 * 39.0, 1.0, {0, 2, 5, 7, 13}},
    {"warm 2900 K", {0.4430, 0.4060}, 1 * 15.0, 1 * 39.0, 1.0, {15, -1, -1, -1, -1}},
    {"ember 1800 K", {0.5496, 0.4081}, 2 * 10.0, 2 * 39.0, 1.0, {1, 6, -1, -1, -1}},
    // Colour LEDs, TOGIALED datasheets (checked 2026-12-09): light = midpoint of the 60 mA range x 39/60.
    // D6 yellow TJ-S2835UG2W8TLC9Y-A5, 585-595 nm, 4-10 lm at 60 mA.
    {"amber", {0.5750, 0.4240}, 4.6, 39.0, 1.0, {4, -1, -1, -1, -1}},
    // D1 red TJ-S2016UG2W6TLC2R-A5, 620-630 nm, 5-10 lm at 60 mA.
    {"red", {0.6900, 0.3000}, 4.9, 39.0, 1.0, {3, -1, -1, -1, -1}},
    // D9 green TJ-S2016UG2W6TLC2G-A5, 515-530 nm, 12-20 lm at 60 mA.
    {"green", {0.1700, 0.7000}, 10.4, 39.0, 0.7, {14, -1, -1, -1, -1}},
    // D5 blue TJ-S2016UG2W6TLC6B-A5, 460-470 nm, 3-8 lm at 60 mA.
    {"blue", {0.1350, 0.0600}, 3.6, 39.0, 0.7, {8, -1, -1, -1, -1}},
}};

// Most light a tile can make (all groups at their caps), in the same lumen units.
double tile_max_lumens();

}  // namespace gaitian
