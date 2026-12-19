(function (root) {
  "use strict";

  var LANE_DIRECTIONS = ["left", "slight left", "sharp left", "straight", "slight right", "right", "sharp right", "uturn"];

  function word(value) {
    return typeof value === "string" ? value.toLowerCase().replace(/_/g, " ").trim().replace(/\s+/g, " ") : "";
  }

  function direction(value) {
    var valueWord = word(value);
    if (valueWord === "straight") return "straight";
    if (valueWord === "uturn" || valueWord === "u turn") return "uturn";
    if (/left/.test(valueWord)) return "left";
    if (/right/.test(valueWord)) return "right";
    return "";
  }

  function canonicalLaneDirection(value) {
    var normalized = word(value);
    if (normalized === "u turn") normalized = "uturn";
    return LANE_DIRECTIONS.indexOf(normalized) === -1 ? "" : normalized;
  }

  function laneInstruction(step, targetModifier) {
    var target = canonicalLaneDirection(targetModifier);
    if (!target || !step || !Array.isArray(step.intersections)) return "";
    // OSRM documents intersections[0] as the intersection for this step's maneuver.
    var intersection = step.intersections[0];
    if (!intersection || !Array.isArray(intersection.lanes) || intersection.lanes.length === 0) return "";
    for (var i = 0; i < intersection.lanes.length; i++) {
      var lane = intersection.lanes[i];
      if (!lane || lane.valid !== true || !Array.isArray(lane.indications)) continue;
      for (var j = 0; j < lane.indications.length; j++) {
        var indication = canonicalLaneDirection(lane.indications[j]);
        if (indication === target) {
          var label = target === "uturn" ? "U-turn" : target;
          return "Lane guidance: follow a lane marked " + label;
        }
      }
    }
    return "";
  }

  function claimVoicePrompt(session, key, voiceEnabled) {
    if (!voiceEnabled || !session || !key) return false;
    if (!session._spoken) session._spoken = {};
    if (session._spoken[key]) return false;
    session._spoken[key] = true;
    return true;
  }

  function distanceMeters(a, b) {
    var rad = Math.PI / 180;
    var lat1 = Number(a[1]) * rad, lat2 = Number(b[1]) * rad;
    var dLat = lat2 - lat1, dLon = (Number(b[0]) - Number(a[0])) * rad;
    var h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  }

  function routeGeometryMatchesIntersection(step) {
    if (!step || !step.maneuver || !Array.isArray(step.maneuver.location) || step.maneuver.location.length < 2 ||
        !step.geometry || !Array.isArray(step.geometry.coordinates) || step.geometry.coordinates.length < 2) return false;
    var location = step.maneuver.location;
    var nearestIndex = -1, nearestMeters = Infinity;
    step.geometry.coordinates.forEach(function (coordinate, index) {
      if (!Array.isArray(coordinate) || coordinate.length < 2) return;
      var distance = distanceMeters(location, coordinate);
      if (distance < nearestMeters) { nearestMeters = distance; nearestIndex = index; }
    });
    if (nearestMeters > 30 || nearestIndex < 0 || nearestIndex >= step.geometry.coordinates.length - 1) return false;
    var nextCoordinate = step.geometry.coordinates[nearestIndex + 1];
    if (!Array.isArray(nextCoordinate) || nextCoordinate.length < 2) return false;
    var radians = Math.PI / 180, lat1 = Number(location[1]) * radians, lat2 = Number(nextCoordinate[1]) * radians;
    var deltaLon = (Number(nextCoordinate[0]) - Number(location[0])) * radians;
    var y = Math.sin(deltaLon) * Math.cos(lat2);
    var x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon);
    var geometryBearing = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    var maneuverBearing = Number(step.maneuver.bearing_after);
    if (!Number.isFinite(geometryBearing) || !Number.isFinite(maneuverBearing) ||
        Math.abs(((geometryBearing - maneuverBearing + 540) % 360) - 180) > 45) return false;
    var intersection = Array.isArray(step.intersections) && step.intersections[0];
    if (!intersection || !Array.isArray(intersection.bearings) || !Number.isInteger(intersection.out) ||
        intersection.out < 0 || intersection.out >= intersection.bearings.length || intersection.entry &&
        intersection.entry[intersection.out] !== true) return false;
    var selectedBearing = Number(intersection.bearings[intersection.out]);
    var routeBearing = Number(step.maneuver.bearing_after);
    if (!Number.isFinite(selectedBearing) || !Number.isFinite(routeBearing)) return false;
    var delta = Math.abs(((selectedBearing - routeBearing + 540) % 360) - 180);
    return delta <= 45;
  }

  function routeDirectionMatches(step, modifierDirection) {
    if (!routeGeometryMatchesIntersection(step)) return false;
    var before = Number(step.maneuver.bearing_before), after = Number(step.maneuver.bearing_after);
    if (!Number.isFinite(before) || !Number.isFinite(after)) return false;
    var turn = ((after - before + 540) % 360) - 180;
    if (modifierDirection === "left") return turn < -10 && turn > -170;
    if (modifierDirection === "right") return turn > 10 && turn < 170;
    if (modifierDirection === "straight") return Math.abs(turn) <= 35;
    return false;
  }

  function verifiedFork(step, modifierDirection) {
    if (!["left", "right", "straight"].includes(modifierDirection) || !routeDirectionMatches(step, modifierDirection)) return false;
    var intersection = step.intersections[0];
    if (!Array.isArray(intersection.bearings) || intersection.bearings.length < 3 ||
        !Array.isArray(intersection.entry) || intersection.entry.length !== intersection.bearings.length ||
        !Number.isInteger(intersection.in) || intersection.in < 0 || intersection.in >= intersection.bearings.length ||
        intersection.in === intersection.out) return false;
    return intersection.bearings.some(function (_, index) {
      return index !== intersection.in && index !== intersection.out && intersection.entry[index] === true;
    });
  }

  function normalizeManeuver(step) {
    step = step && typeof step === "object" ? step : {};
    var maneuver = step.maneuver && typeof step.maneuver === "object" ? step.maneuver : {};
    var type = word(maneuver.type);
    var modifier = word(maneuver.modifier);
    var turnDirection = direction(modifier);
    var road = typeof step.name === "string" ? step.name.trim() : "";
    var base = "Continue";

    var branchVerified = type === "fork" && verifiedFork(step, turnDirection);
    if (type === "fork") {
      base = branchVerified ? "Keep " + turnDirection : "At the fork, follow the highlighted route";
    } else if (type === "off ramp") {
      var exitVerified = (turnDirection === "left" || turnDirection === "right") && routeDirectionMatches(step, turnDirection);
      base = exitVerified ? "Take the " + turnDirection + " exit" : "Take the exit ramp";
    } else if (type === "on ramp") {
      var rampVerified = (turnDirection === "left" || turnDirection === "right") && routeDirectionMatches(step, turnDirection);
      base = rampVerified ? "Take the entrance ramp to the " + turnDirection : "Take the entrance ramp";
    } else if (type === "turn" || type === "end of road") {
      base = turnDirection ? "Turn " + modifier : "Continue";
      if (type === "end of road" && turnDirection) base = "At the end of the road, " + base.toLowerCase();
    } else if (type === "merge") {
      base = turnDirection ? "Merge " + modifier : "Merge";
    } else if (type === "roundabout" || type === "rotary") {
      base = turnDirection ? "At the roundabout, take the " + turnDirection + " exit" : "At the roundabout, follow the highlighted route";
    } else if (type === "exit roundabout") {
      base = "Leave the roundabout";
    } else if (type === "depart") {
      base = road ? "Start on " + road : "Start your journey";
    } else if (type === "continue" || type === "new name") {
      base = road ? "Continue on " + road : "Continue straight";
    } else if (type === "arrive") {
      base = "You have arrived at your destination";
    } else if (type === "notification") {
      base = "Continue on the highlighted route";
    }

    var lane = laneInstruction(step, modifier);
    var icon = "↑";
    if (type === "fork" && branchVerified) icon = turnDirection === "left" ? "↖" : turnDirection === "right" ? "↗" : "↑";
    else if (["turn", "end of road", "off ramp", "on ramp"].indexOf(type) !== -1) icon = turnDirection === "left" ? "←" : turnDirection === "right" ? "→" : "↑";
    else if (type === "roundabout" || type === "rotary" || type === "exit roundabout") icon = "⟳";
    else if (type === "arrive") icon = "◎";
    else if (type === "fork") icon = "…";
    return {
      type: type,
      modifier: modifier,
      instruction: base,
      laneInstruction: lane,
      branchVerified: branchVerified,
      icon: icon,
      displayText: lane ? base + " · " + lane : base,
      spokenText: lane ? base + ". " + lane + "." : base
    };
  }

  function distanceToManeuverMeters(point, steps, startIndex, targetIndex) {
    if (!point || !Array.isArray(steps) || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= steps.length) return null;
    var targetStep = steps[targetIndex];
    var targetLocation = targetStep && targetStep.maneuver && targetStep.maneuver.location;
    if (!Array.isArray(targetLocation) || targetLocation.length < 2) return null;
    if (word(targetStep.maneuver.type) === "depart") return 0;
    var first = Math.max(0, Math.min(Number.isInteger(startIndex) ? startIndex : targetIndex, targetIndex));
    if (first === targetIndex && first > 0 && steps[first - 1] && steps[first - 1]._legIndex === targetStep._legIndex) first--;
    var coordinates = [];
    for (var i = first; i < targetIndex; i++) {
      var routeStep = steps[i];
      if (!routeStep || routeStep._legIndex !== targetStep._legIndex || !routeStep.geometry || !Array.isArray(routeStep.geometry.coordinates)) return null;
      routeStep.geometry.coordinates.forEach(function (coordinate) {
        if (!Array.isArray(coordinate) || coordinate.length < 2) return;
        if (!coordinates.length || distanceMeters(coordinates[coordinates.length - 1], coordinate) > 0.2) coordinates.push(coordinate);
      });
    }
    if (!coordinates.length) return null;
    var last = coordinates[coordinates.length - 1];
    var gapToTarget = distanceMeters(last, targetLocation);
    if (!Number.isFinite(gapToTarget) || gapToTarget > 35) return null;
    if (gapToTarget > 0.2) coordinates.push(targetLocation);
    if (coordinates.length < 2) return distanceMeters([point.lng, point.lat], targetLocation);

    var suffix = new Array(coordinates.length).fill(0);
    for (var j = coordinates.length - 2; j >= 0; j--) suffix[j] = suffix[j + 1] + distanceMeters(coordinates[j], coordinates[j + 1]);
    var bestDistance = Infinity, remaining = null, bestSegment = -1, bestFraction = 0;
    var latitudeScale = 110540, longitudeScale = 111320 * Math.cos(Number(point.lat) * Math.PI / 180);
    for (var k = 0; k < coordinates.length - 1; k++) {
      var a = coordinates[k], b = coordinates[k + 1];
      var ax = (Number(a[0]) - Number(point.lng)) * longitudeScale, ay = (Number(a[1]) - Number(point.lat)) * latitudeScale;
      var bx = (Number(b[0]) - Number(point.lng)) * longitudeScale, by = (Number(b[1]) - Number(point.lat)) * latitudeScale;
      var dx = bx - ax, dy = by - ay, lengthSquared = dx * dx + dy * dy;
      var fraction = lengthSquared ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared)) : 0;
      var projected = [Number(a[0]) + fraction * (Number(b[0]) - Number(a[0])), Number(a[1]) + fraction * (Number(b[1]) - Number(a[1]))];
      var crossTrack = distanceMeters([point.lng, point.lat], projected);
      if (crossTrack < bestDistance) {
        bestDistance = crossTrack;
        bestSegment = k;
        bestFraction = fraction;
        remaining = suffix[k + 1] + distanceMeters(projected, b);
      }
    }
    if (bestSegment === coordinates.length - 2 && bestFraction > 0.98) {
      var previous = coordinates[coordinates.length - 2], destination = coordinates[coordinates.length - 1];
      var routeX = (Number(destination[0]) - Number(previous[0])) * longitudeScale;
      var routeY = (Number(destination[1]) - Number(previous[1])) * latitudeScale;
      var routeLength = Math.sqrt(routeX * routeX + routeY * routeY);
      if (routeLength > 0) {
        var pastX = (Number(point.lng) - Number(destination[0])) * longitudeScale;
        var pastY = (Number(point.lat) - Number(destination[1])) * latitudeScale;
        var pastMeters = (pastX * routeX + pastY * routeY) / routeLength;
        if (pastMeters > Math.max(8, Math.min(20, Number(point.acc) * 0.4 || 8))) return null;
      }
    }
    return Number.isFinite(bestDistance) && bestDistance <= 75 ? remaining : null;
  }

  function promptBands(step, speedMetersPerSecond) {
    var normalized = normalizeManeuver(step);
    var speed = Number(speedMetersPerSecond);
    if (!Number.isFinite(speed) || speed < 0 || speed > 55) speed = 0;
    var complex = ["fork", "off ramp", "on ramp", "roundabout", "rotary", "merge"].indexOf(normalized.type) !== -1;
    var factor = complex ? 1.25 : 1;
    return [
      { max: 40, code: "now" },
      { max: Math.max(250, speed * 12 * factor), code: "near" },
      { max: Math.max(600, speed * 32 * factor), code: "mid" },
      { max: Math.max(1500, speed * 70 * factor), code: "far" }
    ];
  }

  root.NovaNavGuidance = {
    normalizeManeuver: normalizeManeuver,
    promptBands: promptBands,
    distanceToManeuverMeters: distanceToManeuverMeters,
    claimVoicePrompt: claimVoicePrompt
  };
})(globalThis);
