import { PageHeader } from "@/components/ui";
import { TechniqueGrid } from "@/components/technique-views";

export default function PublicTechniqueIndex() {
  return (
    <>
      <PageHeader eyebrow="Weight room" title="Lift technique">
        Watch each lift, then read the key points for every step. Tap a step to freeze the demo on it.
      </PageHeader>
      <TechniqueGrid base="/technique" />
    </>
  );
}
