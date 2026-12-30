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

export function SignIn({ wrongPerson }: { wrongPerson: boolean }) {
  return (
    <main className="tk-gate">
      <h1>Takes</h1>
      <p>{wrongPerson ? "These recordings are private, and this account isn't their owner." : 'These recordings are private. Sign in to see them.'}</p>
      <button type="button" className="tk-button tk-dark" onClick={wrongPerson ? signOut : signIn}>
        {wrongPerson ? 'Sign out' : 'Sign in with Google'}
      </button>
    </main>
  );
}
