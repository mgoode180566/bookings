const test = require('node:test');
const assert = require('node:assert/strict');

test('requireAuth returns a configuration error when Cognito env vars are missing', async () => {
  delete process.env.COGNITO_USER_POOL_ID;
  delete process.env.COGNITO_CLIENT_ID;
  delete require.cache[require.resolve('../src/auth')];

  const { requireAuth } = require('../src/auth');

  let statusCode;
  let responseBody;

  const req = { headers: {} };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  await requireAuth(req, res, () => {
    throw new Error('next should not be called');
  });

  assert.equal(statusCode, 500);
  assert.deepEqual(responseBody, {
    error: 'Authentication is not configured on this server. Set COGNITO_USER_POOL_ID and COGNITO_CLIENT_ID',
  });
});
