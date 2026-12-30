'use client';

const post = (path: string, body: unknown) =>
  fetch(`/api/auth/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function signIn() {
  const r = await post('sign-in/social', { provider: 'google', callbackURL: window.location.href });
  const { url } = await r.json().catch(() => ({ url: null }));
  if (url) window.location.href = url;
}

async function signOut() {
  await post('sign-out', {});
  window.location.reload();
}

/** For the owner to get in. Everyone else can look and listen without it. */
export const SignInOut = ({ signedIn }: { signedIn: boolean }) => (
  <button type="button" className="tk-button" onClick={signedIn ? signOut : signIn}>{signedIn ? 'Sign out' : 'Sign in'}</button>
);
