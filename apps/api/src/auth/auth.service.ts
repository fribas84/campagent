import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isDevLoginEnabled, safeReturnTo } from './dev-login';

interface GoogleUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  imageUrl: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  isGoogleConfigured(): boolean {
    return Boolean(
      this.config.get<string>('GOOGLE_CLIENT_ID') &&
        this.config.get<string>('GOOGLE_CLIENT_SECRET') &&
        this.config.get<string>('GOOGLE_CALLBACK_URL'),
    );
  }

  toPublic(user: User): PublicUser {
    return { id: user.id, email: user.email, name: user.name, imageUrl: user.imageUrl };
  }

  signUser(user: User): string {
    return this.jwt.sign({ sub: user.id, email: user.email });
  }

  googleStartUrl(returnTo: unknown): string {
    const state = this.jwt.sign(
      { purpose: 'oauth-state', returnTo: safeReturnTo(returnTo) },
      { expiresIn: '10m' },
    );
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', this.config.getOrThrow<string>('GOOGLE_CLIENT_ID'));
    url.searchParams.set('redirect_uri', this.config.getOrThrow<string>('GOOGLE_CALLBACK_URL'));
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }

  async completeGoogle(code: string, state: string): Promise<{ token: string; returnTo: string }> {
    let returnTo = '/eventos';
    try {
      const payload = this.jwt.verify<{ purpose?: string; returnTo?: string }>(state);
      if (payload.purpose !== 'oauth-state') throw new Error('state');
      returnTo = safeReturnTo(payload.returnTo);
    } catch {
      throw new UnauthorizedException('El inicio de sesión con Google venció. Probá de nuevo.');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
        client_secret: this.config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
        redirect_uri: this.config.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!tokenRes.ok) {
      throw new UnauthorizedException('Google rechazó el inicio de sesión');
    }
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) {
      throw new UnauthorizedException('Google no devolvió un token');
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!profileRes.ok) {
      throw new UnauthorizedException('No se pudo leer el perfil de Google');
    }
    const profile = (await profileRes.json()) as GoogleUserInfo;
    if (!profile.email || profile.email_verified === false) {
      throw new UnauthorizedException('Google no confirmó el email');
    }

    const user = await this.upsertGoogle({ ...profile, email: profile.email });
    return { token: this.signUser(user), returnTo };
  }

  async devLogin(email: string, name: string): Promise<{ token: string; user: PublicUser }> {
    if (!isDevLoginEnabled(process.env)) {
      throw new ForbiddenException('El ingreso de desarrollo está deshabilitado');
    }
    const normalized = email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email: normalized } });
    const user = existing
      ? await this.prisma.user.update({ where: { id: existing.id }, data: { name } })
      : await this.prisma.user.create({ data: { email: normalized, name } });
    await this.linkMemberships(user);
    return { token: this.signUser(user), user: this.toPublic(user) };
  }

  async userFromToken(token: string): Promise<User> {
    let payload: { sub?: string; purpose?: string };
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new UnauthorizedException('La sesión venció. Volvé a entrar.');
    }
    if (!payload.sub || payload.purpose) {
      throw new UnauthorizedException('Sesión inválida');
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException('Sesión inválida');
    return user;
  }

  private async upsertGoogle(profile: GoogleUserInfo & { email: string }): Promise<User> {
    const email = profile.email.trim().toLowerCase();
    const name = profile.name?.trim() || email;
    const bySub = await this.prisma.user.findUnique({ where: { googleSub: profile.sub } });
    const byEmail = await this.prisma.user.findUnique({ where: { email } });
    if (bySub && byEmail && bySub.id !== byEmail.id) {
      throw new ConflictException('Ese email ya está usado por otra cuenta');
    }
    const existing = bySub ?? byEmail;
    const user = existing
      ? await this.prisma.user.update({
          where: { id: existing.id },
          data: { email, name, googleSub: profile.sub, imageUrl: profile.picture ?? existing.imageUrl },
        })
      : await this.prisma.user.create({
          data: { email, name, googleSub: profile.sub, imageUrl: profile.picture },
        });
    await this.linkMemberships(user);
    return user;
  }

  private async linkMemberships(user: User): Promise<void> {
    await this.prisma.eventMembership.updateMany({
      where: { email: user.email, userId: null },
      data: { userId: user.id },
    });
  }
}
