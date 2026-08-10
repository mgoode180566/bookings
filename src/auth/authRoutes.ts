import express, { type CookieOptions, type Request } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import { getCookieOptions, getFrontendUrl } from '../config';

const router = express.Router();

const cognitoDomain = process.env.COGNITO_DOMAIN ||
  `${process.env.COGNITO_USER_POOL_ID?.replace(/_/g, '') || 'us-east-1UxVTZvAJj'}.auth.${process.env.COGNITO_REGION || 'us-east-1'}.amazoncognito.com`;
const frontendUrl = getFrontendUrl();
const cognitoOauthScopes = process.env.COGNITO_OAUTH_SCOPES || 'openid email profile';
const authCookieOptions: CookieOptions = {
  ...getCookieOptions(),
  httpOnly: true,
};

function getProfilePicture(picture?: string): string | undefined {
  if (!picture) return undefined;

  if (picture.startsWith('http://') || picture.startsWith('https://')) {
    return picture;
  }

  try {
    const parsed = JSON.parse(picture);

    if (
      parsed?.data?.url &&
      typeof parsed.data.url === 'string'
    ) {
      return parsed.data.url;
    }
  } catch {
    // Ignore malformed picture data
  }

  return undefined;
}

const oauthStateCookieName = 'oauth_state';

function getRequestBaseUrl(req: Request) {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const protocol = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto || req.protocol;
  const host = req.get('host');
  return `${protocol}://${host}`;
}

function getCognitoRedirectUri(req: Request) {
  if (process.env.COGNITO_REDIRECT_URI) {
    return process.env.COGNITO_REDIRECT_URI;
  }

  return `${getRequestBaseUrl(req)}/auth/cognito/callback`;
}

function getCognitoBaseUrl() {
  return cognitoDomain.startsWith('http')
    ? cognitoDomain.replace(/\/$/, '')
    : `https://${cognitoDomain.replace(/\/$/, '')}`;
}

function getCognitoTokenUrl() {
  return `${getCognitoBaseUrl()}/oauth2/token`;
}

function getCognitoAuthorizeUrl() {
  return `${getCognitoBaseUrl()}/oauth2/authorize`;
}

interface AuthUserResponse {
  id: string;
  name: string;
  email?: string;
  picture?: string;
  csrfToken: string;
}

router.get('/cognito/login', (req, res) => {
  const url = new URL(getCognitoAuthorizeUrl());
  const state = crypto.randomBytes(32).toString('hex');
  const redirectUri = getCognitoRedirectUri(req);

  url.searchParams.set('client_id', process.env.COGNITO_CLIENT_ID || '44030ivk5s3n5i4c6u1a7du0tv');
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', cognitoOauthScopes);
  url.searchParams.set('state', state);
  url.searchParams.set('identity_provider', 'Google');

  res.cookie(oauthStateCookieName, state, {
    ...authCookieOptions,
    maxAge: 10 * 60 * 1000,
  });

  res.redirect(url.toString());
});

router.get('/facebook', (_req, res) => {
  res.redirect('/auth/cognito/login');
});

router.get('/cognito/callback', async (req, res) => {
  const code = req.query.code as string | undefined;
  const state = req.query.state as string | undefined;
  const expectedState = req.cookies[oauthStateCookieName] as string | undefined;
  const redirectUri = getCognitoRedirectUri(req);

  if (!code) {
    return res.status(400).send('Missing Cognito code');
  }

  if (!state || !expectedState || state !== expectedState) {
    res.clearCookie(oauthStateCookieName, authCookieOptions);
    return res.status(400).send('Invalid Cognito state');
  }

  try {
    const tokenParams = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: process.env.COGNITO_CLIENT_ID!,
      code,
      redirect_uri: redirectUri,
    });

    const tokenResponse = await axios.post(getCognitoTokenUrl(), tokenParams, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...(process.env.COGNITO_CLIENT_SECRET
          ? {
              Authorization: `Basic ${Buffer.from(`${process.env.COGNITO_CLIENT_ID}:${process.env.COGNITO_CLIENT_SECRET}`).toString('base64')}`,
            }
          : {}),
      },
    });

    const idToken = tokenResponse.data.id_token as string | undefined;

    if (!idToken) {
      throw new Error('No id_token returned from Cognito');
    }

    const decodedToken = jwt.decode(idToken) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    } | null;

    const csrfToken = crypto.randomBytes(32).toString('hex');
    const token = jwt.sign(
      {
        id: decodedToken?.sub ?? 'unknown',
        sub: decodedToken?.sub ?? 'unknown',
        name: decodedToken?.name || decodedToken?.email || 'Signed in user',
        email: decodedToken?.email,
        picture: getProfilePicture(decodedToken?.picture),
        csrfToken,
      },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' },
    );

    res.clearCookie(oauthStateCookieName, authCookieOptions);

    res.cookie('auth_token', token, {
      ...authCookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.redirect(frontendUrl);
  } catch (err) {
    console.error(err);
    res.status(500).send('Cognito login failed');
  }
});

router.get('/facebook/callback', (_req, res) => {
  res.redirect('/auth/cognito/callback');
});

router.get('/me', (req, res) => {
  const token = req.cookies.auth_token;

  if (!token) {
    return res.json(null);
  }

  try {
    const user = jwt.verify(token, process.env.JWT_SECRET!) as AuthUserResponse;
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      picture: user.picture,
      csrfToken: user.csrfToken,
    });
  } catch {
    res.json(null);
  }
});

router.post('/logout', (_req, res) => {
  res.clearCookie('auth_token', authCookieOptions);
  res.clearCookie(oauthStateCookieName, authCookieOptions);

  res.json({ ok: true });
});

export default router;