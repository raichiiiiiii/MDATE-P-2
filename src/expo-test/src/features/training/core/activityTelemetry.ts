export type ActivityTelemetrySnapshot = {
  unknownTypes: Record<string, number>;
  launchesByType: Record<string, { attempts: number; successes: number }>;
};

const unknownTypes = new Map<string, number>();
const launchesByType = new Map<string, { attempts: number; successes: number }>();

/** Record an unrecognized activity type encountered by the selector registry. */
export function recordUnknownActivityType(type: string): void {
  const key = type || "<empty>";
  unknownTypes.set(key, (unknownTypes.get(key) ?? 0) + 1);
}

/** Record an activity launch outcome for registry health monitoring. */
export function recordActivityLaunch(type: string, success: boolean): void {
  const current = launchesByType.get(type) ?? { attempts: 0, successes: 0 };
  launchesByType.set(type, {
    attempts: current.attempts + 1,
    successes: current.successes + (success ? 1 : 0),
  });
}

export function getActivityTelemetrySnapshot(): ActivityTelemetrySnapshot {
  return {
    unknownTypes: Object.fromEntries(unknownTypes.entries()),
    launchesByType: Object.fromEntries(launchesByType.entries()),
  };
}

export function resetActivityTelemetry(): void {
  unknownTypes.clear();
  launchesByType.clear();
}
