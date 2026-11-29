export type ActivityDescriptor = {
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
  name?: Record<string, string>;
  instructions?: Record<string, string>;
  iconName?: string;
  position?: number;
  qSetCount?: number;
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
  if (!isPlainRecord(value)) return false;
  return Object.values(value).every((entry) => typeof entry === "string");
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

const LEGACY_EXERCISE_TO_TYPE: Record<string, string> = {
  find_the_pair: "find-the-pair",
  try_to_guess: "challenge",
  tell_me_more: "story-telling",
};

/**
 * Runtime boundary guard mirroring the backend ActivityDescriptor contract.
 * Rejects malformed entries before they reach screen state.
 */
export function parseActivityDescriptor(input: unknown): ActivityDescriptor | null {
  if (!isPlainRecord(input)) return null;
  if (!isNonEmptyString(input.id)) return null;
  if (!isNonEmptyString(input.type)) return null;
  if (!isPlainRecord(input.config)) return null;
  if (typeof input.enabled !== "boolean") return null;

  if (input.order !== undefined && (typeof input.order !== "number" || !Number.isFinite(input.order))) {
    return null;
  }
  if (input.minClientVersion !== undefined && typeof input.minClientVersion !== "string") {
    return null;
  }
  if (input.name !== undefined && !isStringRecord(input.name)) {
    return null;
  }
  if (input.instructions !== undefined && !isStringRecord(input.instructions)) {
    return null;
  }

  return {
    id: input.id,
    type: input.type,
    config: input.config,
    enabled: input.enabled,
    ...(input.order !== undefined ? { order: input.order } : {}),
    ...(input.minClientVersion !== undefined ? { minClientVersion: input.minClientVersion } : {}),
    ...(typeof input.slug === "string" ? { slug: input.slug } : {}),
    ...(input.exerciseType === "try_to_guess" ||
      input.exerciseType === "tell_me_more" ||
      input.exerciseType === "find_the_pair"
      ? { exerciseType: input.exerciseType }
      : {}),
    ...(typeof input.gameMode === "string" ? { gameMode: input.gameMode } : {}),
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.instructions !== undefined ? { instructions: input.instructions } : {}),
    ...(typeof input.iconName === "string" ? { iconName: input.iconName } : {}),
    ...(typeof input.position === "number" && Number.isFinite(input.position)
      ? { position: input.position }
      : {}),
    ...(typeof input.qSetCount === "number" && Number.isFinite(input.qSetCount)
      ? { qSetCount: input.qSetCount }
      : {}),
  };
}

export function parseActivityDescriptorList(input: unknown): ActivityDescriptor[] {
  if (!Array.isArray(input)) {
    throw new Error("The API returned an invalid activity descriptor list.");
  }
  const parsed: ActivityDescriptor[] = [];
  for (const item of input) {
    const descriptor = parseActivityDescriptor(item);
    if (!descriptor) {
      throw new Error("The API returned a malformed activity descriptor.");
    }
    if (descriptor.enabled) {
      parsed.push(descriptor);
    }
  }
  return parsed.sort(
    (left, right) =>
      (left.order ?? Number.MAX_SAFE_INTEGER) - (right.order ?? Number.MAX_SAFE_INTEGER),
  );
}

/**
 * Compatibility adapter converting legacy module submodule rows into
 * ActivityDescriptor items when talking to older API payloads.
 */
export function activityDescriptorFromLegacySubmodule(submodule: {
  id: string;
  slug: string;
  exerciseType: "try_to_guess" | "tell_me_more" | "find_the_pair";
  name: Record<string, string>;
  instructions: Record<string, string>;
  iconName: string;
  position: number;
  qSetCount: number;
  gameMode?: string;
}): ActivityDescriptor {
  const rawType = submodule.gameMode ?? submodule.exerciseType;
  const type = LEGACY_EXERCISE_TO_TYPE[rawType] ?? rawType;
  return {
    id: submodule.id,
    type,
    config: {
      layout: type === "find-the-pair" ? "paired-session" : "qset-list",
      ...(type === "find-the-pair" ? { requiredSetCount: 2, pairsPerSet: 5, pairCount: 10 } : {}),
      submoduleId: submodule.id,
      slug: submodule.slug,
      title: submodule.name,
      instructions: submodule.instructions,
      iconName: submodule.iconName,
      qSetCount: submodule.qSetCount,
      exerciseType: submodule.exerciseType,
      gameMode: rawType,
    },
    enabled: true,
    order: submodule.position,
    slug: submodule.slug,
    exerciseType: submodule.exerciseType,
    gameMode: rawType,
    name: submodule.name,
    instructions: submodule.instructions,
    iconName: submodule.iconName,
    position: submodule.position,
    qSetCount: submodule.qSetCount,
  };
}
