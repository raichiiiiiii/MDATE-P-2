import type { GameProps } from "../registry";
import ActivityLaunchPanel from "../shared/ActivityLaunchPanel";

export { storyTellingEngine } from "./storyTellingModel";
export { default as StoryTellingView } from "./StoryTellingView";

export default function StoryTellingActivityEntry({ config, onComplete }: GameProps) {
  return (
    <ActivityLaunchPanel
      activityType="story-telling"
      config={config}
      onComplete={onComplete}
      defaultTitle="Story Telling"
    />
  );
}
