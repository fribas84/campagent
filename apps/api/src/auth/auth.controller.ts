import { Body, Controller, Get, HttpCode, NotImplementedException, Post, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { User } from '@prisma/client';
import { Response } from 'express';
import { CurrentUser } from '../common/current-user.decorator';
import { Public } from '../common/public.decorator';
import { AuthService } from './auth.service';
import { isDevLoginEnabled } from './dev-login';
import { DevLoginDto } from './dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get('google')
  google(@Query('returnTo') returnTo: string | undefined, @Res() res: Response): void {
    if (!this.auth.isGoogleConfigured()) {
      throw new NotImplementedException(
        'Google SSO no está configurado. Completá GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET, o usá el ingreso de desarrollo.',
      );
    }
    res.redirect(this.auth.googleStartUrl(returnTo));
  }

  @Public()
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const web = this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3000';
    if (error || !code || !state) {
      res.redirect(`${web}/?error=google`);
      return;
    }
    try {
      const result = await this.auth.completeGoogle(code, state);
      const url = new URL('/auth/callback', web);
      url.searchParams.set('token', result.token);
      url.searchParams.set('returnTo', result.returnTo);
      res.redirect(url.toString());
    } catch {
      res.redirect(`${web}/?error=google`);
    }
  }

  @Public()
  @Get('config')
  getConfig() {
    return { google: this.auth.isGoogleConfigured(), devLogin: isDevLoginEnabled() };
  }

  @Public()
  @Post('dev-login')
  @HttpCode(200)
  devLogin(@Body() dto: DevLoginDto) {
    return this.auth.devLogin(dto.email, dto.name);
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    return this.auth.toPublic(user);
  }
}
