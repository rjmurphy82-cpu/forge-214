import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { TechniqueDetail } from "@/components/technique-views";
import { TECHNIQUES, getTechnique } from "@/lib/technique";

export const instant = false;

export function generateStaticParams() {
  return TECHNIQUES.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { title: `${getTechnique((await params).slug)?.name ?? "Lift"} technique` };
}

export default async function PublicLiftPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = getTechnique((await params).slug);
  if (!t) notFound();
  return (
    <>
      <PageHeader eyebrow="Technique" title={t.name}>{t.summary}</PageHeader>
      <TechniqueDetail t={t} base="/technique" />
    </>
  );
}
