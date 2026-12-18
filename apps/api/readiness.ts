async function available(check: () => Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), 4000);
    });
    return await Promise.race([check().then(() => true), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function readiness(database: () => Promise<void>, ping: () => Promise<string>) {
  const [postgres, redis] = await Promise.all([
    available(database),
    available(async () => {
      if ((await ping()) !== 'PONG') throw Error('Unexpected queue reply');
    }),
  ]);
  const ready = postgres && redis;
  return Response.json(
    { ready, postgres, redis },
    { status: ready ? 200 : 503, headers: { 'cache-control': 'no-store' } },
  );
}
