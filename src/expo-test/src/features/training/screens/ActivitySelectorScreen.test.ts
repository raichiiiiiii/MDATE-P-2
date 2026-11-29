import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, test } from "node:test";

const require = createRequire(import.meta.url);
const Module = require("node:module") as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const originalLoad = Module._load;
const reactNativeWeb = require("react-native-web");

Module._load = function mockedLoad(request: string, parent: unknown, isMain: boolean) {
  if (request === "react-native") return reactNativeWeb;
  if (request === "@expo/vector-icons") {
    return { Ionicons: () => null, MaterialCommunityIcons: () => null };
  }
  if (request === "expo-secure-store" || request === "expo-modules-core") {
    return {};
  }
  if (request === "expo-router") {
    return {
      useRouter: () => ({ push: () => {}, back: () => {} }),
      useLocalSearchParams: () => ({}),
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

async function loadTargets() {
  const [{ ActivityListDispatcher }, { parseActivityDescriptorList }] = await Promise.all([
    import("./ActivitySelectorScreen.js"),
    import("../activityDescriptor.js"),
  ]);
  return { ActivityListDispatcher, parseActivityDescriptorList };
}

describe("ActivitySelectorScreen — ActivityListDispatcher integration", () => {
  test("renders UnsupportedActivity fallback on unknown type without throwing or blocking siblings", async () => {
    const { ActivityListDispatcher, parseActivityDescriptorList } = await loadTargets();
    const activities = parseActivityDescriptorList([
      {
        id: "act-unknown",
        type: "experimental-ar-game",
        config: { title: { en: "Future AR" } },
        enabled: true,
        order: 0,
      },
      {
        id: "act-known",
        type: "challenge",
        config: {
          submoduleId: "sub-2",
          title: { en: "Daily Challenge" },
          instructions: { en: "Answer aloud" },
          qSets: [],
        },
        enabled: true,
        order: 1,
      },
    ]);

    const html = renderToStaticMarkup(
      createElement(ActivityListDispatcher, {
        activities,
        onComplete: () => {},
      }),
    );

    assert.match(html, /This activity isn&#x27;t supported in your current version/);
    assert.match(html, /experimental-ar-game/);
    assert.ok(html.length > 0);
  });

  test("dispatches 3 backend activity types through the registry without throwing", async () => {
    const { ActivityListDispatcher, parseActivityDescriptorList } = await loadTargets();
    const activities = parseActivityDescriptorList([
      {
        id: "act-1",
        type: "find-the-pair",
        config: { layout: "paired-session", pairCount: 10, submoduleId: "act-1", qSets: [] },
        enabled: true,
        order: 0,
      },
      {
        id: "act-2",
        type: "challenge",
        config: { layout: "qset-list", submoduleId: "act-2", qSets: [] },
        enabled: true,
        order: 1,
      },
      {
        id: "act-3",
        type: "story-telling",
        config: { layout: "qset-list", submoduleId: "act-3", qSets: [] },
        enabled: true,
        order: 2,
      },
    ]);

    const html = renderToStaticMarkup(
      createElement(ActivityListDispatcher, {
        activities,
        onComplete: () => {},
      }),
    );

    assert.doesNotMatch(html, /Unsupported activity/);
    assert.match(html, /Loading activity/);
  });
});
