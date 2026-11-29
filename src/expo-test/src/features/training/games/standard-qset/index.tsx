import type { GameProps } from "../registry";
import ActivityLaunchPanel from "../shared/ActivityLaunchPanel";

export { standardQSetEngine } from "./standardQSetModel";
export { default as StandardQSetView } from "./StandardQSetView";

export default function StandardQSetActivityEntry({ config, onComplete }: GameProps) {
  return (
    <ActivityLaunchPanel
      activityType="standard-qset"
      config={config}
      onComplete={onComplete}
      defaultTitle="Practice Questions"
    />
  );
}
