import { accountCommand } from '@workflow/contracts';
import { settings, authenticate, logout, session, resetPassword } from '@workflow/database';

const fail = (error: string, status: number) => Response.json({ error }, { status });
export async function account(input: unknown, old: string) {
  const result = accountCommand.safeParse(input);
  if (!result.success) return fail('Check your details and password length.', 400);
  const data = result.data;
  if (data.action === 'who')
    return Response.json((await session(old)) ?? { email: null, workspace: 'local-preview' });
  if (
    data.action === 'settings' ||
    data.action === 'profile' ||
    data.action === 'grant' ||
    data.action === 'revoke'
  ) {
    if (!old) return fail('Sign in first.', 401);
    const value = await settings(old, data);
    return value
      ? Response.json(value)
      : fail('Check workspace ownership and member ID. Reload if your session changed.', 403);
  }
  let token = '';
  if (data.action === 'reset') {
    if (!(await resetPassword(data.code, data.password)))
      return fail('Invalid or expired code.', 400);
  } else if (data.action === 'logout') await logout(old);
  else {
    const issued = await authenticate(data.action, data.email, data.password, old);
    if (!issued)
      return fail('Unable to sign in or register. Check your details or try again later.', 401);
    token = issued;
  }
  return Response.json(
    { ok: true },
    {
      headers: {
        'set-cookie':
          'relay_session=' +
          token +
          '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
          (token ? 43200 : 0),
      },
    },
  );
}
