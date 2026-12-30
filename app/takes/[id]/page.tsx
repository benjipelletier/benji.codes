import { Gate } from '@takes/components/Gate';
import { SessionPage } from '@takes/components/SessionPage';

export const dynamic = 'force-dynamic';

export default async function TakesSession({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Gate>
      <SessionPage id={id} />
    </Gate>
  );
}
