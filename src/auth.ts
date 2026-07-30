import { Request, Response, NextFunction } from 'express';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import jwt from 'jsonwebtoken';

const userPoolId = process.env.COGNITO_USER_POOL_ID;
const clientId = '44030ivk5s3n5i4c6u1a7du0tv';

type CognitoVerifier = Awaited<ReturnType<typeof CognitoJwtVerifier.create>>;
let verifier: CognitoVerifier | null = null;

function getVerifier() {
  if (!userPoolId || !clientId) {
    throw new Error('Missing COGNITO_USER_POOL_ID or COGNITO_CLIENT_ID');
  }

  if (!verifier) {
    verifier = CognitoJwtVerifier.create({
      userPoolId,
      tokenUse: 'access',
      clientId,
    });
  }

  return verifier;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;
  const sessionToken = req.cookies.auth_token;

  if (sessionToken) {
    try {
      const payload = jwt.verify(sessionToken, process.env.JWT_SECRET!) as {
        sub?: string;
        id?: string;
      };

      req.user = {
        sub: payload.sub ?? payload.id ?? '',
      };
      next();
      return;
    } catch {
      // fall through to bearer-token verification if present
    }
  }

  if (!userPoolId || !clientId) {
    res.status(500).json({
      error: 'Authentication is not configured on this server. Set COGNITO_USER_POOL_ID and COGNITO_CLIENT_ID',
    });
    return;
  }

  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing access token' });
    return;
  }

  try {
    const token = authHeader.slice('Bearer '.length);
    const payload = await getVerifier().verify(token);

    req.user = {
      sub: payload.sub ?? '',
    };

    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
  }
}
