import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { config } from '../config';
import { verifyJwt } from './jwt';

const PUBLIC = 'isPublic';
/** Rotta accessibile senza token. */
export const Public = () => SetMetadata(PUBLIC, true);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; user?: string }>();
    const [type, token] = (req.headers['authorization'] ?? '').split(' ');
    const cfg = config();
    const payload = type === 'Bearer' && token ? verifyJwt(token, cfg.jwtSecret) : null;
    if (!payload || !cfg.allowedEmails.includes(payload.sub)) throw new UnauthorizedException();
    req.user = payload.sub;
    return true;
  }
}
