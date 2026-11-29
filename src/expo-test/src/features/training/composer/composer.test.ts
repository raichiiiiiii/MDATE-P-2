import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";

import {
  isModuleComposerEnabled,
  setModuleComposerEnabledForTest,
} from "../core/featureFlags.js";
import type { ModuleVersionLink } from "./composerApi.js";
import {
  computeDraftSummary,
  mergeLinkQSets,
  reorderComposerLinks,
} from "./composerModel.js";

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
  if (request === "expo-router") {
    return {
      useRouter: () => ({ push: () => {}, back: () => {}, replace: () => {} }),
      useLocalSearchParams: () => ({}),
    };
  }
  if (request === "expo-secure-store" || request === "expo-modules-core") {
    return {};
  }
  return originalLoad.call(this, request, parent, isMain);
};

function makeLinks(): ModuleVersionLink[] {
  return [
    {
      id: "link-1",
      moduleVersionId: "ver-1",
      libraryId: "lib-1",
      position: 0,
      rewardOverride: null,
      draftQSets: [
        {
          title: { en: "Draft Extra" },
          difficultyIndex: 1,
          position: 0,
          rewardCoins: 10,
        },
      ],
      library: {
        id: "lib-1",
        slug: "pair-animals",
        exerciseType: "find_the_pair",
        gameMode: "find_the_pair",
        name: { en: "Pair Animals" },
        instructions: { en: "Match pairs" },
        iconName: "puzzle",
        defaultRewardPool: 30,
        isActive: true,
        qsetCount: 1,
        usedByModuleCount: 1,
        qSets: [
          {
            id: "lib-qset-1",
            libraryId: "lib-1",
            title: { en: "Library Set" },
            difficultyIndex: 0,
            position: 0,
            defaultRewardCoins: 20,
            questions: [],
          },
        ],
      },
    },
    {
      id: "link-2",
      moduleVersionId: "ver-1",
      libraryId: "lib-2",
      position: 1,
      rewardOverride: 45,
      draftQSets: [],
      library: {
        id: "lib-2",
        slug: "story-park",
        exerciseType: "tell_me_more",
        gameMode: "story_telling",
        name: { en: "Story Park" },
        instructions: { en: "Tell story" },
        iconName: "book",
        defaultRewardPool: 25,
        isActive: true,
        qsetCount: 0,
        usedByModuleCount: 1,
        qSets: [],
      },
    },
  ];
}

describe("Module Composer frontend model & feature flag", () => {
  test("reorderComposerLinks produces minimal PUT position updates", () => {
    const links = makeLinks();
    const { reordered, updates } = reorderComposerLinks(links, 1, 0);

    assert.deepEqual(
      reordered.map((l) => ({ id: l.id, position: l.position })),
      [
        { id: "link-2", position: 0 },
        { id: "link-1", position: 1 },
      ],
    );
    assert.deepEqual(updates, [
      { linkId: "link-2", position: 0 },
      { linkId: "link-1", position: 1 },
    ]);
  });

  test("mergeLinkQSets merges library QSets before draft-local QSets and computeDraftSummary uses reward overrides", () => {
    const links = makeLinks();
    const merged = mergeLinkQSets(links[0]!);
    assert.deepEqual(
      merged.map((s) => ({ source: s.source, title: s.title.en, position: s.position })),
      [
        { source: "library", title: "Library Set", position: 0 },
        { source: "draft", title: "Draft Extra", position: 1 },
      ],
    );

    const summary = computeDraftSummary(links);
    assert.deepEqual(summary, {
      submoduleCount: 2,
      libraryQSetCount: 1,
      draftQSetCount: 1,
      totalQSetCount: 2,
      totalRewardCoins: 75, // 30 (default) + 45 (override)
    });
  });

  test("ENABLE_MODULE_COMPOSER flag defaults to false and toggles cleanly", () => {
    setModuleComposerEnabledForTest(null);
    assert.equal(isModuleComposerEnabled(), false);
    setModuleComposerEnabledForTest(true);
    assert.equal(isModuleComposerEnabled(), true);
    setModuleComposerEnabledForTest(null);
  });

  test("SubmoduleGameHostScreen defaults source to published and honors preview when requested", async () => {
    const { resolveSubmoduleHostSource } = await import("../screens/SubmoduleGameHostScreen.js");
    assert.equal(resolveSubmoduleHostSource(undefined, undefined), "published");
    assert.equal(resolveSubmoduleHostSource("published", "preview"), "published");
    assert.equal(resolveSubmoduleHostSource("preview", undefined), "preview");
    assert.equal(resolveSubmoduleHostSource(undefined, "preview"), "preview");
  });
});
