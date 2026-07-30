import 'dotenv/config';

const DEFAULT_FRONTEND_URL = '';
const DEFAULT_BACKEND_URL = '';
const DEFAULT_HOST = 'http://bookings-prod.eba-dzjjz2kb.us-east-1.elasticbeanstalk.com/';
//const DEFAULT_PORT = 8080;

function readEnv(name: string, fallback = ''): string {
  return process.env[name] || fallback;
}

function parseList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isProductionEnvironment(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function getHost(): string {
  return readEnv('HOST', DEFAULT_HOST);
}

// export function getPort(defaultPort = DEFAULT_PORT): number {
//   const parsed = Number(readEnv('PORT', String(defaultPort)));
//   return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultPort;
// }

export function getFrontendUrl(): string {
  return readEnv('FRONTEND_URL', DEFAULT_FRONTEND_URL);
}

export function getBackendUrl(): string {
  return readEnv('BACKEND_URL', readEnv('APP_URL', readEnv('API_URL', DEFAULT_BACKEND_URL)));
}

export function getCognitoRedirectUri(): string {
  return readEnv('COGNITO_REDIRECT_URI', `${getBackendUrl()}/auth/cognito/callback`);
}

export function getAllowedOrigins(): string[] {
  const configuredOrigins = parseList(readEnv('CORS_ALLOWED_ORIGINS'));
  const defaults = [
    getFrontendUrl(),
    getBackendUrl(),
  ];

  return Array.from(new Set([...configuredOrigins, ...defaults].filter(Boolean)));
}

export function getCookieOptions() {
  const secure = isProductionEnvironment();

  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
  };
}
