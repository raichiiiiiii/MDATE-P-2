import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  activityDescriptorFromLegacySubmodule,
  parseActivityDescriptor,
  parseActivityDescriptorList,
} from "./activityDescriptor.js";

describe("ActivityDescriptor API boundary validation", () => {
  test("accepts valid descriptors, filters disabled items, and sorts by order", () => {
    const parsed = parseActivityDescriptorList([
      {
        id: "act-b",
        type: "challenge",
        config: { layout: "qset-list" },
        enabled: true,
        order: 2,
      },
      {
        id: "act-disabled",
        type: "story-telling",
        config: {},
        enabled: false,
        order: 0,
      },
      {
        id: "act-a",
        type: "find-the-pair",
        config: { pairCount: 10 },
        enabled: true,
        order: 1,
        minClientVersion: "1.0.0",
      },
    ]);

    assert.deepEqual(
      parsed.map((item) => item.id),
      ["act-a", "act-b"],
    );
  });

  test("rejects malformed descriptors at the API boundary", () => {
    assert.equal(parseActivityDescriptor(null), null);
    assert.equal(parseActivityDescriptor({ id: "", type: "challenge", config: {}, enabled: true }), null);
    assert.equal(parseActivityDescriptor({ id: "1", type: "challenge", config: [], enabled: true }), null);
    assert.equal(parseActivityDescriptor({ id: "1", type: "challenge", config: {}, enabled: "yes" }), null);

    assert.throws(
      () => parseActivityDescriptorList({ invalid: true }),
      /invalid activity descriptor list/i,
    );
    assert.throws(
      () => parseActivityDescriptorList([{ id: "1", type: "", config: {}, enabled: true }]),
      /malformed activity descriptor/i,
    );
  });

  test("converts legacy submodule entries into canonical ActivityDescriptors", () => {
    const descriptor = activityDescriptorFromLegacySubmodule({
      id: "sub-1",
      slug: "pairs",
      exerciseType: "find_the_pair",
      name: { en: "Find the Pair" },
      instructions: { en: "Match cards" },
      iconName: "cards",
      position: 0,
      qSetCount: 2,
    });
    assert.equal(descriptor.type, "find-the-pair");
    assert.equal(descriptor.enabled, true);
    assert.equal(descriptor.config.pairCount, 10);
  });
});
