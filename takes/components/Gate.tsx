import { getViewer } from '@takes/lib/session';
import { SignIn } from './SignIn';

/** Only the owner sees anything. The routes check again for themselves. */
export async function Gate({ children }: { children: React.ReactNode }) {
  const { isOwner, signedIn } = await getViewer();
  return isOwner ? <>{children}</> : <SignIn wrongPerson={signedIn} />;
}
