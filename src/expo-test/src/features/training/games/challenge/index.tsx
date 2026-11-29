import type { GameProps } from "../registry";
import ActivityLaunchPanel from "../shared/ActivityLaunchPanel";

export { challengeEngine } from "./challengeModel";
export { default as ChallengeView } from "./ChallengeView";

export default function ChallengeActivityEntry({ config, onComplete }: GameProps) {
  return (
    <ActivityLaunchPanel
      activityType="challenge"
      config={config}
      onComplete={onComplete}
      defaultTitle="Challenge"
    />
  );
}
