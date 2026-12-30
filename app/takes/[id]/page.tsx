import { SessionPage } from '@takes/components/SessionPage';
import { getViewer } from '@takes/lib/session';

export const dynamic = 'force-dynamic';

export default async function TakesSession({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { isOwner } = await getViewer();
  return <SessionPage id={id} isOwner={isOwner} />;
}
