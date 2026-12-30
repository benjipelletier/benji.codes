import 'server-only';
import { cookies } from 'next/headers';
import { auth } from '@/lib/auth';

/** Whose recordings these are: TAKES_OWNER_EMAIL, else the jazz app's owner. Unset: nobody gets in. */
export function ownerEmail(): string | null {
  return process.env.TAKES_OWNER_EMAIL || process.env.JAZZ_OWNER_EMAIL || null;
}

async function signedInAs(): Promise<string | null> {
  // `next dev` is the only thing that sets NODE_ENV=development; builds and Vercel never read this.
  if (process.env.NODE_ENV === 'development') {
    const dev = (await cookies()).get('takes_dev_user')?.value;
    if (dev) return dev;
  }
  try {
    const { data } = await auth.getSession();
    // An address somebody typed but never proved is not theirs.
    return data?.user?.emailVerified ? data.user.email : null;
  } catch {
    return null;
  }
}

export async function getViewer() {
  const email = await signedInAs();
  const owner = ownerEmail();
  return { signedIn: Boolean(email), isOwner: Boolean(owner && email && email.toLowerCase() === owner.toLowerCase()) };
}

type Handler<C> = (request: Request, context: C) => Promise<Response>;

/** Wraps every Takes route: the owner's own pages may call it, and nobody else. */
export function ownerOnly<C>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    const site = request.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin' && !(site === 'none' && request.method === 'GET')) return refuse(403, 'Wrong site');
    const { isOwner } = await getViewer();
    if (!isOwner) return refuse(401, 'Not signed in as the owner');
    return handler(request, context);
  };
}

export const refuse = (status: number, error: string) => Response.json({ error }, { status });
