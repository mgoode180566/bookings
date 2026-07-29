import { Request, Response, NextFunction } from 'express';
import { CognitoJwtVerifier } from 'aws-jwt-verify';

const userPoolId = process.env.COGNITO_USER_POOL_ID;
const clientId = process.env.COGNITO_CLIENT_ID;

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
  if (!userPoolId || !clientId) {
    res.status(500).json({
      error: 'Authentication is not configured on this server. Set COGNITO_USER_POOL_ID and COGNITO_CLIENT_ID',
    });
    return;
  }

  const authHeader = req.headers.authorization;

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
