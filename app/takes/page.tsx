import { Home } from '@takes/components/Home';
import { getViewer } from '@takes/lib/session';

export const dynamic = 'force-dynamic';

export default async function TakesPage() {
  return <Home {...await getViewer()} />;
}
