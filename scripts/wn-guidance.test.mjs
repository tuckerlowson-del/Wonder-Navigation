import assert from "node:assert/strict";
import "../android/app/src/main/assets/www/wn-guidance.js";
import test from "node:test";

const { normalizeManeuver, promptBands, distanceToManeuverMeters, claimVoicePrompt } = globalThis.NovaNavGuidance;

function fork(modifier = "left", overrides = {}) {
  const configs = {
    left: { before: 90, after: 0, next: [0, 0.001], bearings: [90, 0, 180], out: 1 },
    right: { before: 90, after: 180, next: [0, -0.001], bearings: [90, 0, 180], out: 2 },
    straight: { before: 100, after: 90, next: [0.001, 0], bearings: [100, 90, 0], out: 1 }
  };
  const config = configs[modifier];
  const base = {
    name: "",
    geometry: { type: "LineString", coordinates: [[0, 0], config.next] },
    maneuver: { type: "fork", modifier, location: [0, 0], bearing_before: config.before, bearing_after: config.after },
    intersections: [{ bearings: config.bearings, entry: [false, true, true], in: 0, out: config.out }]
  };
  return { ...base, ...overrides };
}

test("fork prompts require route geometry, connected alternatives and matching selected bearing", () => {
  assert.equal(normalizeManeuver(fork("left")).instruction, "Keep left");
  assert.equal(normalizeManeuver(fork("right")).instruction, "Keep right");
  assert.equal(normalizeManeuver(fork("straight")).instruction, "Keep straight");

  const noGeometry = fork("left", { geometry: null });
  assert.equal(normalizeManeuver(noGeometry).instruction, "At the fork, follow the highlighted route");
  const noAlternative = fork("left", { intersections: [{ bearings: [90, 0, 180], entry: [false, true, false], in: 0, out: 1 }] });
  assert.equal(normalizeManeuver(noAlternative).instruction, "At the fork, follow the highlighted route");
  const wrongBearing = fork("left", { maneuver: { ...fork().maneuver, bearing_after: 180 } });
  assert.equal(normalizeManeuver(wrongBearing).instruction, "At the fork, follow the highlighted route");
});

test("lane guidance uses only valid, exact indications at the maneuver intersection", () => {
  const step = {
    maneuver: { type: "turn", modifier: "left" },
    intersections: [{ lanes: [
      { valid: false, indications: ["left"] },
      { valid: true, indications: ["straight"] },
      { valid: true, indications: ["slight_left"] },
      { valid: true, indications: ["left"] }
    ] }]
  };
  const result = normalizeManeuver(step);
  assert.equal(result.laneInstruction, "Lane guidance: follow a lane marked left");
  assert.match(result.spokenText, /Lane guidance/);

  assert.equal(normalizeManeuver({ ...step, intersections: [{ lanes: [{ valid: "true", indications: ["left"] }] }] }).laneInstruction, "");
  assert.equal(normalizeManeuver({ ...step, intersections: [{ lanes: [{ valid: true, indications: ["right"] }] }] }).laneInstruction, "");
  assert.equal(normalizeManeuver({ ...step, intersections: [{ lanes: [{ valid: true, indications: ["slight_left"] }] }] }).laneInstruction, "", "a slight-left lane must not be labelled ordinary left");
  assert.equal(normalizeManeuver({ ...step, intersections: [{ lanes: [{ valid: true, indications: ["left"] }] }, { lanes: [{ valid: true, indications: ["left"] }] }] }).laneInstruction, "Lane guidance: follow a lane marked left");
  assert.equal(normalizeManeuver({ ...step, intersections: [{ lanes: [] }, { lanes: [{ valid: true, indications: ["left"] }] }] }).laneInstruction, "");
});

test("lane indications preserve slight, sharp, and U-turn labels", () => {
  const makeStep = (modifier, indication) => ({
    maneuver: { type: "turn", modifier },
    intersections: [{ lanes: [{ valid: true, indications: [indication] }] }]
  });
  assert.equal(normalizeManeuver(makeStep("slight left", "slight_left")).laneInstruction, "Lane guidance: follow a lane marked slight left");
  assert.equal(normalizeManeuver(makeStep("sharp right", "sharp_right")).laneInstruction, "Lane guidance: follow a lane marked sharp right");
  assert.equal(normalizeManeuver(makeStep("left", "slight_left")).laneInstruction, "");
  assert.equal(normalizeManeuver(makeStep("sharp left", "left")).laneInstruction, "");
  assert.equal(normalizeManeuver(makeStep("uturn", "u_turn")).laneInstruction, "Lane guidance: follow a lane marked U-turn");
});

test("muted voice prompts remain eligible after unmuting", () => {
  const session = {};
  assert.equal(claimVoicePrompt(session, "turn:near", false), false);
  assert.equal(session._spoken, undefined, "muting must not consume the prompt");
  assert.equal(claimVoicePrompt(session, "turn:near", true), true);
  assert.equal(claimVoicePrompt(session, "turn:near", true), false, "a delivered prompt is only claimed once");
});

test("ordinary maneuvers and exits use provider type/modifier without invented lane data", () => {
  assert.equal(normalizeManeuver({ maneuver: { type: "turn", modifier: "sharp right" } }).instruction, "Turn sharp right");
  assert.equal(normalizeManeuver({ maneuver: { type: "off ramp", modifier: "left" } }).instruction, "Take the exit ramp");
  assert.equal(normalizeManeuver({ maneuver: { type: "notification" } }).instruction, "Continue on the highlighted route");
  assert.equal(normalizeManeuver({ maneuver: { type: "arrive" } }).instruction, "You have arrived at your destination");
  assert.equal(normalizeManeuver({ maneuver: { type: "fork", modifier: "left" }, instruction: "Keep left" }).instruction, "At the fork, follow the highlighted route");
});

test("distance prompts follow route geometry and fail closed when step geometry is missing", () => {
  const steps = [
    { _legIndex: 0, maneuver: { type: "depart", location: [0, 0] }, geometry: { coordinates: [[0, 0], [0.001, 0]] } },
    { _legIndex: 0, maneuver: { type: "turn", modifier: "left", location: [0.001, 0] }, geometry: { coordinates: [[0.001, 0], [0.001, 0.001]] } }
  ];
  const along = distanceToManeuverMeters({ lng: 0.0005, lat: 0 }, steps, 0, 1);
  assert.ok(along > 50 && along < 65, `expected about 56 m along the route, got ${along}`);
  assert.equal(distanceToManeuverMeters({ lng: 0.0005, lat: 0 }, steps, 1, 1), along);
  assert.equal(distanceToManeuverMeters({ lng: 0.0005, lat: 0 }, [{ ...steps[0], geometry: null }, steps[1]], 0, 1), null);
  assert.equal(distanceToManeuverMeters({ lng: 0.0005, lat: 0 }, [{ ...steps[0], _legIndex: 1 }, steps[1]], 0, 1), null);
  assert.equal(distanceToManeuverMeters({ lng: 0.0012, lat: 0, acc: 5 }, steps, 0, 1), null, "do not announce after passing the maneuver");
});

test("speed-aware announcement distances increase with speed and complex maneuvers", () => {
  const quiet = promptBands({ maneuver: { type: "turn", modifier: "left" } }, 0);
  const fast = promptBands({ maneuver: { type: "turn", modifier: "left" } }, 30);
  const complex = promptBands({ maneuver: { type: "fork", modifier: "left" } }, 30);
  assert.deepEqual(quiet.map(x => x.code), ["now", "near", "mid", "far"]);
  assert.ok(fast.every((x, i) => x.max >= quiet[i].max));
  assert.ok(complex[1].max > fast[1].max);
  assert.ok(complex[3].max > complex[2].max);
  assert.equal(promptBands({ maneuver: { type: "turn", modifier: "left" } }, 100)[3].max, quiet[3].max);
});
