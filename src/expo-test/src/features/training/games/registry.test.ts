import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  getActivityTelemetrySnapshot,
  recordActivityLaunch,
  recordUnknownActivityType,
  resetActivityTelemetry,
} from "../core/activityTelemetry.js";
import {
  isActivityRegistryEnabled,
  setActivityRegistryEnabledForTest,
} from "../core/featureFlags.js";
import {
  GAME_REGISTRY,
  getGameComponent,
  resolveActivityTypeKey,
} from "./registry.js";

describe("Frontend Game Registry", () => {
  test("resolves all canonical registered game types", () => {
    for (const key of ["challenge", "find-the-pair", "standard-qset", "story-telling"]) {
      const Component = getGameComponent(key);
      assert.ok(Component, `Expected ${key} to resolve in GAME_REGISTRY`);
      assert.equal(Component, GAME_REGISTRY[key]);
    }
  });

  test("maps legacy backend aliases to canonical registry keys", () => {
    assert.equal(resolveActivityTypeKey("find_the_pair"), "find-the-pair");
    assert.equal(resolveActivityTypeKey("try_to_guess"), "challenge");
    assert.equal(resolveActivityTypeKey("tell_me_more"), "story-telling");
    assert.equal(resolveActivityTypeKey("standard_qset"), "standard-qset");
    assert.equal(getGameComponent("find_the_pair"), GAME_REGISTRY["find-the-pair"]);
    assert.equal(getGameComponent("try_to_guess"), GAME_REGISTRY["challenge"]);
  });

  test("returns null for unknown, empty, and prototype-property keys", () => {
    assert.equal(getGameComponent("unknown-future-game"), null);
    assert.equal(getGameComponent(""), null);
    assert.equal(getGameComponent("   "), null);
    assert.equal(getGameComponent("toString"), null);
    assert.equal(getGameComponent("constructor"), null);
  });

  test("supports rollback feature flag and records unknown/launch telemetry", () => {
    assert.equal(isActivityRegistryEnabled(), true);
    setActivityRegistryEnabledForTest(false);
    assert.equal(isActivityRegistryEnabled(), false);
    setActivityRegistryEnabledForTest(null);

    resetActivityTelemetry();
    recordUnknownActivityType("vr-maze");
    recordUnknownActivityType("vr-maze");
    recordActivityLaunch("challenge", true);
    recordActivityLaunch("challenge", false);

    assert.deepEqual(getActivityTelemetrySnapshot(), {
      unknownTypes: { "vr-maze": 2 },
      launchesByType: { challenge: { attempts: 2, successes: 1 } },
    });
  });
});
