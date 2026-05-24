import { createClient, type User } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const allowedEmails = (process.env.ALLOWED_AUTH_EMAILS || '')
  .split(',')
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

if (!supabaseUrl) {
  throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL in environment');
}

if (!supabaseAnonKey) {
  throw new Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY in environment');
}

const authClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false },
});

export async function getAuthenticatedUser(request: Request): Promise<{ user: User } | { error: Response }> {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  if (!token) {
    return { error: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }) };
  }

  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data.user) {
    return { error: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }) };
  }

  if (allowedEmails.length > 0) {
    const email = data.user.email?.toLowerCase();
    if (!email || !allowedEmails.includes(email)) {
      return { error: new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }) };
    }
  }

  return { user: data.user };
}