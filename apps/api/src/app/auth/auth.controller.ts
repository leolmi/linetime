import { Body, Controller, Get, HttpCode, Logger, NotFoundException, Param, Post, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { config } from '../config';
import { DbService, UserDoc } from '../db.service';
import { Public } from './auth.guard';
import { signJwt, verifyJwt } from './jwt';
import { authorizeUrl, fetchProfile, Profile, ProviderId, PROVIDERS } from './oauth';

/** Quanto vale il giro sul provider e il codice monouso per la web app. */
const STATE_MINUTES = 10;
const CODE_MS = 2 * 60_000;
const COOKIE = 'lt_oauth';

interface HttpReq {
  headers: Record<string, string | string[] | undefined>;
  protocol?: string;
  user?: string;
}
interface HttpRes {
  setHeader(name: string, value: string): void;
  redirect(url: string): void;
}

const header = (req: HttpReq, name: string) => {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
};

function cookie(req: HttpReq, name: string): string | undefined {
  for (const part of (header(req, 'cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

/** Indirizzo pubblico del server: da PUBLIC_URL o dalla richiesta (anche dietro proxy). */
function publicUrl(req: HttpReq): string {
  const cfg = config();
  if (cfg.publicUrl) return cfg.publicUrl;
  const proto = (header(req, 'x-forwarded-proto') ?? req.protocol ?? 'http').split(',')[0].trim();
  const host = (header(req, 'x-forwarded-host') ?? header(req, 'host') ?? 'localhost').split(',')[0].trim();
  return `${proto}://${host}`;
}

const webUrl = (req: HttpReq) => config().webUrl || publicUrl(req);
const callbackUrl = (req: HttpReq, provider: ProviderId) => `${publicUrl(req)}/api/auth/${provider}/callback`;

function providerOf(name: string) {
  const provider = name as ProviderId;
  const app = PROVIDERS.includes(provider) ? config().providers[provider] : null;
  if (!app) throw new NotFoundException();
  return { provider, app };
}

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private readonly db: DbService) {}

  /** Provider configurati sul server (la pagina di accesso mostra solo questi). */
  @Public()
  @Get('providers')
  providers(): ProviderId[] {
    const cfg = config().providers;
    return PROVIDERS.filter((p) => cfg[p]);
  }

  /** Utente della sessione (dichiarata prima di ':provider', che altrimenti la coprirebbe). */
  @Get('me')
  async me(@Req() req: HttpReq) {
    const user = await this.db.users.findOne({ _id: req.user ?? '' });
    if (!user) throw new UnauthorizedException();
    return publicUser(user);
  }

  /** Avvia l'accesso: rimanda alla pagina di consenso del provider. */
  @Public()
  @Get(':provider')
  start(@Param('provider') name: string, @Req() req: HttpReq, @Res() res: HttpRes) {
    const { provider, app } = providerOf(name);
    const nonce = randomBytes(16).toString('base64url');
    const state = signJwt(`${provider}.${nonce}`, config().jwtSecret, STATE_MINUTES / 1440);
    const secure = publicUrl(req).startsWith('https:') ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${COOKIE}=${nonce}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${STATE_MINUTES * 60}${secure}`);
    res.redirect(authorizeUrl(provider, app, callbackUrl(req, provider), state));
  }

  /** Ritorno dal provider: crea o ritrova l'utente e rimanda alla web app con un codice monouso. */
  @Public()
  @Get(':provider/callback')
  async callback(
    @Param('provider') name: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Req() req: HttpReq,
    @Res() res: HttpRes,
  ) {
    const { provider, app } = providerOf(name);
    const back = (query: string) => {
      res.setHeader('Set-Cookie', `${COOKIE}=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0`);
      res.redirect(`${webUrl(req)}/#/login?${query}`);
    };
    const nonce = cookie(req, COOKIE);
    const signed = state ? verifyJwt(state, config().jwtSecret) : null;
    if (!code || !nonce || signed?.sub !== `${provider}.${nonce}`) return back('error=failed');
    try {
      const profile = await fetchProfile(provider, app, callbackUrl(req, provider), code);
      const user = await this.userFor(profile);
      if (!user) return back('error=denied');
      const once = randomBytes(24).toString('base64url');
      await this.db.logins.insertOne({ _id: once, userId: user._id, expiresAt: new Date(Date.now() + CODE_MS) });
      back(`code=${once}`);
    } catch (err) {
      this.logger.error(`Accesso ${provider} fallito: ${(err as Error).message}`);
      back('error=failed');
    }
  }

  /** Scambia il codice monouso con la sessione. */
  @Public()
  @Post('exchange')
  @HttpCode(200)
  async exchange(@Body() body: { code?: string }) {
    const code = typeof body?.code === 'string' ? body.code : '';
    const login = code ? await this.db.logins.findOneAndDelete({ _id: code }) : null;
    if (!login || login.expiresAt.getTime() < Date.now()) throw new UnauthorizedException({ message: 'invalid' });
    const user = await this.db.users.findOne({ _id: login.userId });
    if (!user) throw new UnauthorizedException({ message: 'invalid' });
    const cfg = config();
    return { token: signJwt(user._id, cfg.jwtSecret, cfg.jwtDays), user: publicUser(user) };
  }

  /**
   * Utente dell'accesso social: lo stesso se l'accesso è già collegato, altrimenti quello con la
   * stessa email verificata (accesso collegato), altrimenti nuovo. Null se non ammesso.
   */
  private async userFor(p: Profile): Promise<UserDoc | null> {
    const identity = `${p.provider}:${p.id}`;
    const email = p.email?.trim().toLowerCase();
    const allowed = config().allowedUsers;
    if (allowed.length && !allowed.includes('*') && !allowed.includes(identity) && !(email && allowed.includes(email))) {
      this.logger.warn(`Accesso non ammesso: ${identity} ${email ?? ''}`);
      return null;
    }
    const now = new Date();
    const profile = { ...(p.name ? { name: p.name } : {}), ...(p.picture ? { picture: p.picture } : {}), lastLogin: now };
    const known = (await this.db.users.findOne({ identities: identity })) ?? (email ? await this.db.users.findOne({ email }) : null);
    if (known) {
      await this.db.users.updateOne(
        { _id: known._id },
        { $set: { ...profile, ...(email && !known.email ? { email } : {}) }, $addToSet: { identities: identity } },
      );
      return { ...known, ...profile };
    }
    const user: UserDoc = { _id: randomUUID(), identities: [identity], ...(email ? { email } : {}), ...profile, createdAt: now };
    await this.db.users.insertOne(user);
    return user;
  }
}

const publicUser = (u: UserDoc) => ({ id: u._id, name: u.name ?? '', email: u.email ?? '', picture: u.picture ?? '' });
