import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Request, Response } from "express";

import type { ActivityPolicyRule } from "../../domain/training/ActivityDescriptor.js";
import type {
  PublishedModuleDetails,
  TrainingContentRepository,
} from "../../domain/training/TrainingContentRepository.js";
import { createTrainingContentHandlers } from "../../main/http/controllers/trainingContentHandlers.js";
import { ActivityPolicyService } from "./ActivityPolicyService.js";
import { TrainingContentService } from "./TrainingContentService.js";

const MODULE_ID = "11111111-1111-4111-8111-111111111111";

function makeModule(): PublishedModuleDetails {
  return {
    id: MODULE_ID,
    slug: "module-1",
    versionId: "22222222-2222-4222-8222-222222222222",
    versionNumber: 1,
    title: { en: "Module 1" },
    description: { en: "Module description" },
    supportedLanguages: ["en", "ms"],
    submoduleCount: 3,
    submodules: [
      {
        id: "act-3",
        slug: "story",
        exerciseType: "tell_me_more",
        gameMode: "story_telling",
        name: { en: "Story" },
        instructions: { en: "Tell a story" },
        iconName: "book",
        position: 2,
        qSetCount: 1,
      },
      {
        id: "act-1",
        slug: "pair",
        exerciseType: "find_the_pair",
        gameMode: "find_the_pair",
        name: { en: "Pair" },
        instructions: { en: "Match pairs" },
        iconName: "cards",
        position: 0,
        qSetCount: 2,
      },
      {
        id: "act-2",
        slug: "guess",
        exerciseType: "try_to_guess",
        gameMode: "challenge",
        name: { en: "Guess" },
        instructions: { en: "Answer prompts" },
        iconName: "mic",
        position: 1,
        qSetCount: 3,
      },
    ],
  };
}

function makeContentRepo(module: PublishedModuleDetails | null): TrainingContentRepository {
  return {
    listPublishedModules: async () => [],
    getPublishedModuleById: async () => module,
    listQSetsBySubmoduleId: async () => null,
    getPublishedQSetById: async () => null,
    getPublishedMediaAssetById: async () => null,
  };
}

function makeMockResponse() {
  const state: { statusCode: number; body: unknown } = { statusCode: 200, body: undefined };
  const res = {
    locals: { userId: "user-123" },
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      return this;
    },
  } as unknown as Response;
  return { res, state };
}

describe("ActivityPolicyService", () => {
  test("normalizes types, filters disabled activities, and sorts by policy order", () => {
    const rules: Record<string, ActivityPolicyRule> = {
      "act-1": { enabled: true, order: 20 },
      "act-2": { enabled: false, order: 5 },
      "act-3": { enabled: true, order: 10 },
    };
    const policy = new ActivityPolicyService({ getRulesForModule: () => rules });
    const activities = policy.evaluateModuleActivities(makeModule());

    assert.deepEqual(
      activities.map((item) => ({ id: item.id, type: item.type, order: item.order })),
      [
        { id: "act-3", type: "story-telling", order: 10 },
        { id: "act-1", type: "find-the-pair", order: 20 },
      ],
    );
    assert.equal(activities[1]?.config.layout, "paired-session");
    assert.equal(activities[1]?.config.pairCount, 10);
  });

  test("enforces staged rollout minClientVersion, entitlements, experiment buckets, time windows, and daily limits", () => {
    const rules: Record<string, ActivityPolicyRule> = {
      "act-1": {
        minClientVersion: "2.1.0",
        requiredTier: "pro",
        minLevel: 3,
        allowedBuckets: ["treatment"],
        availableFrom: "2026-01-01T00:00:00Z",
        availableUntil: "2026-12-31T23:59:59Z",
        dailyLimit: 2,
      },
      "act-2": { enabled: true },
      "act-3": { dailyLimit: 1 },
    };
    const policy = new ActivityPolicyService({ getRulesForModule: () => rules });
    const module = makeModule();

    // Missing/old client version & wrong tier & exceeded daily limit on act-3
    const blocked = policy.evaluateModuleActivities(module, {
      clientVersion: "2.0.9",
      subscriptionTier: "free",
      userLevel: 5,
      experimentBucket: "treatment",
      now: new Date("2026-06-01T12:00:00Z"),
      dailyCompletedCountByActivityId: { "act-1": 0, "act-3": 1 },
    });
    assert.deepEqual(blocked.map((item) => item.id), ["act-2"]);

    // Eligible client version, tier, bucket, window, and remaining daily quota
    const allowed = policy.evaluateModuleActivities(module, {
      clientVersion: "2.1.0",
      subscriptionTier: "pro",
      userLevel: 3,
      experimentBucket: "treatment",
      now: new Date("2026-06-01T12:00:00Z"),
      dailyCompletedCountByActivityId: { "act-1": 1, "act-3": 0 },
    });
    assert.deepEqual(allowed.map((item) => item.id), ["act-1", "act-2", "act-3"]);
  });
});

describe("Training content activity endpoint handlers", () => {
  test("GET /modules/:moduleId/activities returns enabled, policy-ordered ActivityDescriptor[]", async () => {
    const policy = new ActivityPolicyService({
      getRulesForModule: () => ({
        "act-1": { enabled: true, order: 2, minClientVersion: "1.5.0" },
        "act-2": { enabled: true, order: 1 },
        "act-3": { enabled: false, order: 0 },
      }),
    });
    const service = new TrainingContentService(makeContentRepo(makeModule()), policy);
    const { listModuleActivitiesController, getModuleController } = createTrainingContentHandlers(
      service,
      "./storage/media",
    );

    const req = {
      params: { moduleId: MODULE_ID },
      header: (name: string) => (name.toLowerCase() === "x-client-version" ? "1.6.0" : undefined),
    } as unknown as Request;
    const { res, state } = makeMockResponse();
    await listModuleActivitiesController(req, res, () => {});

    assert.equal(state.statusCode, 200);
    const payload = state.body as { data: Array<{ id: string; type: string; enabled: boolean }> };
    assert.deepEqual(
      payload.data.map((item) => ({ id: item.id, type: item.type, enabled: item.enabled })),
      [
        { id: "act-2", type: "challenge", enabled: true },
        { id: "act-1", type: "find-the-pair", enabled: true },
      ],
    );

    // Legacy compatibility: GET /modules/:moduleId retains submodules alongside activities.
    const moduleRes = makeMockResponse();
    await getModuleController(req, moduleRes.res, () => {});
    const modulePayload = moduleRes.state.body as {
      data: { submodules: unknown[]; activities: Array<{ id: string }> };
    };
    assert.equal(modulePayload.data.submodules.length, 3);
    assert.deepEqual(modulePayload.data.activities.map((a) => a.id), ["act-2", "act-1"]);
  });

  test("GET /modules/:moduleId/activities rejects invalid UUID and handles missing modules", async () => {
    const service = new TrainingContentService(makeContentRepo(null));
    const { listModuleActivitiesController } = createTrainingContentHandlers(service, "./storage/media");

    const invalidReq = { params: { moduleId: "not-a-uuid" }, header: () => undefined } as unknown as Request;
    const invalidRes = makeMockResponse();
    await listModuleActivitiesController(invalidReq, invalidRes.res, () => {});
    assert.equal(invalidRes.state.statusCode, 400);

    const missingReq = { params: { moduleId: MODULE_ID }, header: () => undefined } as unknown as Request;
    const missingRes = makeMockResponse();
    await listModuleActivitiesController(missingReq, missingRes.res, () => {});
    assert.equal(missingRes.state.statusCode, 404);
  });
});
