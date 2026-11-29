import type { LocalizedText } from "./TrainingContentRepository.js";

export type CanonicalActivityType =
  | "find-the-pair"
  | "challenge"
  | "story-telling"
  | "standard-qset";

export interface ActivityDescriptor {
  id: string;
  type: string;
  config: Record<string, unknown>;
  enabled: boolean;
  order?: number;
  minClientVersion?: string;
  // Legacy compatibility fields retained for one release cycle.
  slug?: string;
  exerciseType?: "try_to_guess" | "tell_me_more" | "find_the_pair";
  gameMode?: string;
  name?: LocalizedText;
  instructions?: LocalizedText;
  iconName?: string;
  position?: number;
  qSetCount?: number;
}

export interface ActivityPolicyRule {
  enabled?: boolean;
  order?: number;
  minClientVersion?: string;
  requiredTier?: string;
  requiredEntitlements?: string[];
  minLevel?: number;
  allowedBuckets?: string[];
  availableFrom?: string;
  availableUntil?: string;
  dailyLimit?: number;
  configOverrides?: Record<string, unknown>;
}

export interface ActivityPolicyContext {
  userId?: string;
  clientVersion?: string;
  subscriptionTier?: string;
  entitlements?: string[];
  userLevel?: number;
  experimentBucket?: string;
  now?: Date;
  dailyCompletedCountByActivityId?: Record<string, number>;
}
