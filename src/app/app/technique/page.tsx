import { PageHeader } from "@/components/ui";
import { TechniqueGrid } from "@/components/technique-views";

export const instant = false;
export const metadata = { title: "Technique" };

export default function TechniquePage() {
  return (
    <>
      <PageHeader
        eyebrow="Coaching library"
        title="Technique"
        actions={<a href="/technique" target="_blank" rel="noreferrer" className="btn-ghost">Student view ↗</a>}
      >
        Animated demos of every tested lift with the key coaching points. Students can open the same pages from their My PRs page.
      </PageHeader>
      <TechniqueGrid base="/app/technique" />
    </>
  );
}
