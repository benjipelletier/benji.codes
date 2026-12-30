import { Gate } from '@takes/components/Gate';
import { Home } from '@takes/components/Home';

export const dynamic = 'force-dynamic';

export default function TakesPage() {
  return (
    <Gate>
      <Home />
    </Gate>
  );
}
