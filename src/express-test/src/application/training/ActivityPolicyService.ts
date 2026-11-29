import type {
  ActivityDescriptor,
  ActivityPolicyContext,
  ActivityPolicyRule,
} from "../../domain/training/ActivityDescriptor.js";
import type {
  PublishedModuleDetails,
  SubmoduleSummary,
} from "../../domain/training/TrainingContentRepository.js";

const LEGACY_TO_CANONICAL_TYPE: Record<string, string> = {
  find_the_pair: "find-the-pair",
  "find-the-pair": "find-the-pair",
  challenge: "challenge",
  try_to_guess: "challenge",
  story_telling: "story-telling",
  "story-telling": "story-telling",
  tell_me_more: "story-telling",
  standard_qset: "standard-qset",
  "standard-qset": "standard-qset",
};

const TYPE_DEFAULT_CONFIG: Record<string, Record<string, unknown>> = {
  "find-the-pair": {
    layout: "paired-session",
    requiredSetCount: 2,
    pairsPerSet: 5,
    pairCount: 10,
  },
  challenge: {
    layout: "qset-list",
  },
  "story-telling": {
    layout: "qset-list",
  },
  "standard-qset": {
    layout: "qset-list",
  },
};

function parseSemver(version: string): [number, number, number] | null {
  const cleaned = version.trim().replace(/^v/i, "").split("-")[0];
  const parts = cleaned?.split(".");
  if (!parts || parts.length === 0 || parts.length > 3) return null;
  const nums = [0, 0, 0];
  for (let i = 0; i < parts.length; i += 1) {
    const parsed = Number(parts[i]);
    if (!Number.isInteger(parsed) || parsed < 0) return null;
    nums[i] = parsed;
  }
  return [nums[0]!, nums[1]!, nums[2]!];
}

export function isClientVersionSupported(
  clientVersion: string | undefined,
  minClientVersion: string | undefined,
): boolean {
  if (!minClientVersion) return true;
  const minimum = parseSemver(minClientVersion);
  if (!minimum) return true;
  if (!clientVersion) return false;
  const current = parseSemver(clientVersion);
  if (!current) return false;
  for (let i = 0; i < 3; i += 1) {
    if (current[i]! > minimum[i]!) return true;
    if (current[i]! < minimum[i]!) return false;
  }
  return true;
}

export function resolveExperimentBucket(userId: string | undefined): string {
  if (!userId) return "control";
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return hash % 2 === 0 ? "control" : "treatment";
}

export function normalizeActivityType(rawType: string): string {
  const trimmed = rawType.trim();
  return LEGACY_TO_CANONICAL_TYPE[trimmed] ?? trimmed;
}

export interface ActivityPolicyProvider {
  getRulesForModule(moduleId: string): Record<string, ActivityPolicyRule>;
}

/**
 * Evaluates server-side availability, staged rollout, entitlements, experiment
 * buckets, time windows, and ordering for module activities.
 */
export class ActivityPolicyService {
  constructor(
    private readonly ruleProvider: ActivityPolicyProvider = {
      getRulesForModule: () => ({}),
    },
  ) {}

  evaluateModuleActivities(
    module: PublishedModuleDetails,
    context: ActivityPolicyContext = {},
  ): ActivityDescriptor[] {
    const rulesByActivityId = this.ruleProvider.getRulesForModule(module.id);
    const descriptors = module.submodules.map((submodule) =>
      this.toActivityDescriptor(submodule, rulesByActivityId[submodule.id], context),
    );

    return descriptors
      .filter((descriptor) => descriptor.enabled)
      .sort(
        (left, right) =>
          (left.order ?? Number.MAX_SAFE_INTEGER) -
          (right.order ?? Number.MAX_SAFE_INTEGER),
      );
  }

  private toActivityDescriptor(
    submodule: SubmoduleSummary,
    rule: ActivityPolicyRule | undefined,
    context: ActivityPolicyContext,
  ): ActivityDescriptor {
    const rawType = submodule.gameMode ?? submodule.exerciseType;
    const type = normalizeActivityType(rawType);
    const enabled = this.isActivityEnabled(submodule.id, rule, context);
    const baseConfig = TYPE_DEFAULT_CONFIG[type] ?? { layout: "qset-list" };

    return {
      id: submodule.id,
      type,
      config: {
        ...baseConfig,
        submoduleId: submodule.id,
        slug: submodule.slug,
        title: submodule.name,
        instructions: submodule.instructions,
        iconName: submodule.iconName,
        qSetCount: submodule.qSetCount,
        exerciseType: submodule.exerciseType,
        gameMode: submodule.gameMode ?? rawType,
        ...rule?.configOverrides,
      },
      enabled,
      order: rule?.order ?? submodule.position,
      ...(rule?.minClientVersion ? { minClientVersion: rule.minClientVersion } : {}),
      // Legacy fields retained for one release cycle.
      slug: submodule.slug,
      exerciseType: submodule.exerciseType,
      gameMode: submodule.gameMode ?? rawType,
      name: submodule.name,
      instructions: submodule.instructions,
      iconName: submodule.iconName,
      position: submodule.position,
      qSetCount: submodule.qSetCount,
    };
  }

  private isActivityEnabled(
    activityId: string,
    rule: ActivityPolicyRule | undefined,
    context: ActivityPolicyContext,
  ): boolean {
    if (!rule) return true;
    if (rule.enabled === false) return false;
    if (!isClientVersionSupported(context.clientVersion, rule.minClientVersion)) {
      return false;
    }
    if (rule.requiredTier && context.subscriptionTier !== rule.requiredTier) {
      return false;
    }
    if (rule.requiredEntitlements && rule.requiredEntitlements.length > 0) {
      const held = new Set(context.entitlements ?? []);
      if (!rule.requiredEntitlements.every((item) => held.has(item))) {
        return false;
      }
    }
    if (
      typeof rule.minLevel === "number" &&
      (context.userLevel ?? 0) < rule.minLevel
    ) {
      return false;
    }
    if (rule.allowedBuckets && rule.allowedBuckets.length > 0) {
      const bucket = context.experimentBucket ?? resolveExperimentBucket(context.userId);
      if (!rule.allowedBuckets.includes(bucket)) {
        return false;
      }
    }

    const now = context.now ?? new Date();
    if (rule.availableFrom) {
      const start = new Date(rule.availableFrom);
      if (!Number.isNaN(start.getTime()) && now < start) return false;
    }
    if (rule.availableUntil) {
      const end = new Date(rule.availableUntil);
      if (!Number.isNaN(end.getTime()) && now > end) return false;
    }
    if (typeof rule.dailyLimit === "number") {
      const count = context.dailyCompletedCountByActivityId?.[activityId] ?? 0;
      if (count >= rule.dailyLimit) return false;
    }

    return true;
  }
}
