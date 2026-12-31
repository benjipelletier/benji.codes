import { TunePage } from '@takes/components/TunePage';

export default async function TakesTune({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <TunePage slug={decodeURIComponent(slug)} />;
}
