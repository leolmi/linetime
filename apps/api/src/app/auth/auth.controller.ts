import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { randomInt, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { config } from '../config';
import { DbService } from '../db.service';
import { signJwt } from './jwt';
import { MailService } from './mail.service';
import { Public } from './auth.guard';

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60_000;
const RESEND_MS = 60_000;

const hashPin = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString('hex');
const normEmail = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly db: DbService,
    private readonly mail: MailService,
  ) {}

  /** Genera un nuovo PIN e lo invia via mail. Risponde sempre ok per non rivelare le email valide. */
  @Public()
  @Post('pin')
  @HttpCode(200)
  async requestPin(@Body() body: { email?: string }) {
    const email = normEmail(body?.email);
    if (!config().allowedEmails.includes(email)) {
      this.logger.warn(`Richiesta PIN per email non autorizzata: ${email}`);
      return { ok: true };
    }
    const user = await this.db.users.findById(email).lean();
    if (user?.pinSentAt && Date.now() - user.pinSentAt.getTime() < RESEND_MS) {
      throw new HttpException({ message: 'too-soon' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const pin = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const salt = randomBytes(16).toString('hex');
    await this.mail.sendPin(email, pin);
    await this.db.users.updateOne(
      { _id: email },
      { $set: { pinHash: hashPin(pin, salt), pinSalt: salt, pinSentAt: new Date(), failed: 0 }, $unset: { lockedUntil: 1 } },
      { upsert: true },
    );
    return { ok: true };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: { email?: string; pin?: string }) {
    const email = normEmail(body?.email);
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    const cfg = config();
    const user = cfg.allowedEmails.includes(email) ? await this.db.users.findById(email).lean() : null;
    if (!user?.pinHash || !user.pinSalt) throw new UnauthorizedException({ message: 'invalid' });
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new HttpException({ message: 'locked' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const given = Buffer.from(hashPin(pin, user.pinSalt), 'hex');
    const expected = Buffer.from(user.pinHash, 'hex');
    if (!/^\d{6}$/.test(pin) || !timingSafeEqual(given, expected)) {
      const failed = (user.failed ?? 0) + 1;
      await this.db.users.updateOne(
        { _id: email },
        failed >= MAX_FAILED
          ? { $set: { failed: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } }
          : { $set: { failed } },
      );
      throw new UnauthorizedException({ message: 'invalid' });
    }
    await this.db.users.updateOne({ _id: email }, { $set: { failed: 0 }, $unset: { lockedUntil: 1 } });
    return { token: signJwt(email, cfg.jwtSecret, cfg.jwtDays), email };
  }

  @Get('me')
  me(@Req() req: { user: string }) {
    return { email: req.user };
  }
}
