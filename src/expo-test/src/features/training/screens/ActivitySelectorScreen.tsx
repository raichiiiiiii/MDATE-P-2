import { Suspense } from "react";
import type { ActivityDescriptor } from "../activityDescriptor";
import ActivityLoading from "../components/ActivityLoading";
import ActivitySelectorShell from "../components/ActivitySelectorShell";
import UnsupportedActivity from "../components/UnsupportedActivity";
import { getGameComponent } from "../games/registry";
import { useActivitySelector } from "./useActivitySelector";

export function ActivityListDispatcher({
  activities,
  onComplete,
}: {
  activities: ActivityDescriptor[];
  onComplete: (result: unknown) => void;
}) {
  return (
    <>
      {activities.map((activity) => {
        const Game = getGameComponent(activity.type);
        if (!Game) return <UnsupportedActivity key={activity.id} type={activity.type} />;
        return (
          <Suspense fallback={<ActivityLoading />} key={activity.id}>
            <Game config={activity.config} onComplete={onComplete} />
          </Suspense>
        );
      })}
    </>
  );
}

export default function ActivitySelectorScreen() {
  const { visibleActivities, onComplete, shellProps } = useActivitySelector();
  return (
    <ActivitySelectorShell {...shellProps}>
      <ActivityListDispatcher activities={visibleActivities} onComplete={onComplete} />
    </ActivitySelectorShell>
  );
}
