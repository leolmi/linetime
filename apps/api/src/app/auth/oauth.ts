/**
 * Accesso con Google, Facebook e Instagram (OAuth 2, codice di autorizzazione) senza librerie esterne.
 * Instagram: "Instagram API with Instagram Login", vale solo per account professionali (business/creator)
 * e non fornisce l'email.
 */
export type ProviderId = 'google' | 'facebook' | 'instagram';
export const PROVIDERS: ProviderId[] = ['google', 'facebook', 'instagram'];

export interface OAuthApp {
  id: string;
  secret: string;
}

/** Profilo normalizzato restituito dal provider. */
export interface Profile {
  provider: ProviderId;
  id: string;
  /** Solo se verificata dal provider. */
  email?: string;
  name?: string;
  picture?: string;
}

const FB = 'https://graph.facebook.com/v23.0';

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: unknown };
  if (!res.ok || body.error) throw new Error(`OAuth ${res.status}: ${JSON.stringify(body.error ?? body)}`);
  return body;
}

const form = (data: Record<string, string>) =>
  ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data) }) as const;

/** URL della pagina di consenso del provider. */
export function authorizeUrl(provider: ProviderId, app: OAuthApp, redirectUri: string, state: string): string {
  const common = { client_id: app.id, redirect_uri: redirectUri, response_type: 'code', state };
  const q = (base: string, extra: Record<string, string>) => `${base}?${new URLSearchParams({ ...common, ...extra })}`;
  switch (provider) {
    case 'google':
      return q('https://accounts.google.com/o/oauth2/v2/auth', { scope: 'openid email profile', prompt: 'select_account' });
    case 'facebook':
      return q('https://www.facebook.com/v23.0/dialog/oauth', { scope: 'public_profile,email' });
    case 'instagram':
      return q('https://www.instagram.com/oauth/authorize', { scope: 'instagram_business_basic' });
  }
}

/** Scambia il codice con un token e legge il profilo. */
export async function fetchProfile(provider: ProviderId, app: OAuthApp, redirectUri: string, code: string): Promise<Profile> {
  const grant = { client_id: app.id, client_secret: app.secret, redirect_uri: redirectUri, code, grant_type: 'authorization_code' };
  switch (provider) {
    case 'google': {
      const tok = await json<{ access_token: string }>(await fetch('https://oauth2.googleapis.com/token', form(grant)));
      const p = await json<{ sub: string; email?: string; email_verified?: boolean; name?: string; picture?: string }>(
        await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tok.access_token}` } }),
      );
      return { provider, id: p.sub, email: p.email_verified ? p.email : undefined, name: p.name, picture: p.picture };
    }
    case 'facebook': {
      const tok = await json<{ access_token: string }>(await fetch(`${FB}/oauth/access_token`, form(grant)));
      const p = await json<{ id: string; email?: string; name?: string; picture?: { data?: { url?: string } } }>(
        await fetch(`${FB}/me?${new URLSearchParams({ fields: 'id,name,email,picture', access_token: tok.access_token })}`),
      );
      // Facebook restituisce solo email confermate
      return { provider, id: p.id, email: p.email, name: p.name, picture: p.picture?.data?.url };
    }
    case 'instagram': {
      const raw = await json<{ access_token?: string; data?: { access_token: string }[] }>(
        await fetch('https://api.instagram.com/oauth/access_token', form(grant)),
      );
      const token = raw.access_token ?? raw.data?.[0]?.access_token;
      if (!token) throw new Error('OAuth instagram: token mancante');
      const p = await json<{ user_id?: string; id?: string; username?: string; name?: string; profile_picture_url?: string }>(
        await fetch(`https://graph.instagram.com/me?${new URLSearchParams({ fields: 'user_id,username,name,profile_picture_url', access_token: token })}`),
      );
      return { provider, id: String(p.user_id ?? p.id), name: p.name || p.username, picture: p.profile_picture_url };
    }
  }
}
