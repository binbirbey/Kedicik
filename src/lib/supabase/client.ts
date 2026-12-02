import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

const createFallbackBuilder = () =>
  new Proxy(
    {},
    {
      get: (_target, prop) => {
        const method = String(prop);

        if (method === 'then') {
          return (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
        }

        if (
          [
            'select',
            'eq',
            'gt',
            'gte',
            'lt',
            'lte',
            'in',
            'contains',
            'like',
            'ilike',
            'neq',
            'order',
            'limit',
            'single',
            'maybeSingle',
            'insert',
            'update',
            'delete',
            'upsert',
            'match',
            'filter',
            'range',
            'csv',
            'override',
            'throwOnError',
            'returns',
            'not',
            'or',
          ].includes(method)
        ) {
          return (..._args: unknown[]) => createFallbackBuilder();
        }

        return (..._args: unknown[]) => createFallbackBuilder();
      },
    },
  );

const createFallbackChannel = () =>
  new Proxy(
    {},
    {
      get: (_target, prop) => {
        const method = String(prop);

        if (method === 'on') {
          return () => createFallbackChannel();
        }

        if (method === 'subscribe') {
          return () => ({ unsubscribe() {} });
        }

        if (method === 'then') {
          return (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
        }

        return (..._args: unknown[]) => createFallbackChannel();
      },
    },
  );

const createFallbackAuth = () => ({
  getSession: async () => ({ data: { session: null }, error: null }),
  getUser: async () => ({ data: { user: null }, error: null }),
  onAuthStateChange: () => ({
    data: { subscription: { unsubscribe() {} } },
    error: null,
  }),
  signInWithPassword: async () => ({ data: { user: null, session: null }, error: null }),
  signUp: async () => ({ data: { user: null, session: null }, error: null }),
  signOut: async () => ({ error: null }),
  resetPasswordForEmail: async () => ({ data: null, error: null }),
});

const fallbackClient = new Proxy(
  {},
  {
    get: (_target, prop) => {
      const name = String(prop);

      if (name === 'auth') return createFallbackAuth();
      if (name === 'from') return () => createFallbackBuilder();
      if (name === 'channel') return () => createFallbackChannel();
      if (name === 'removeChannel') return () => undefined;
      if (name === 'storage') {
        return {
          from: () => ({
            upload: async () => ({ data: null, error: null }),
            getPublicUrl: () => ({ data: { publicUrl: '' } }),
          }),
        };
      }

      return (..._args: unknown[]) => Promise.resolve({ data: null, error: null });
    },
  },
);

export function isSupabaseConfigured(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return Boolean(url && key && /^https:\/\//.test(url));
}

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    return fallbackClient as unknown as SupabaseClient;
  }

  if (!client) {
    client = createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_ANON_KEY!);
  }

  return client;
}

export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    return Reflect.get(getSupabase(), prop);
  },
});
