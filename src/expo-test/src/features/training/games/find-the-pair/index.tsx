import type { GameProps } from "../registry";
import ActivityLaunchPanel from "../shared/ActivityLaunchPanel";

export { findThePairEngine } from "./findThePairEngine";
export { default as FindThePairView } from "./FindThePairView";

export default function FindThePairActivityEntry({ config, onComplete }: GameProps) {
  return (
    <ActivityLaunchPanel
      activityType="find-the-pair"
      config={{ layout: "paired-session", ...config }}
      onComplete={onComplete}
      defaultTitle="Find the Pair"
    />
  );
}
