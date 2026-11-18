import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export interface AdminSessionResult {
  user: { id: string; email?: string | null; user_metadata?: Record<string, any> } | null;
  actor: string;
  unauthorized: NextResponse | null;
}

/**
 * Verifies an authenticated Supabase curator session for /api/admin/* endpoints.
 */
export async function requireAdminSession(): Promise<AdminSessionResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      user: null,
      actor: 'anonymous',
      unauthorized: NextResponse.json(
        { success: false, error: 'Unauthorized curator session.' },
        { status: 401 }
      ),
    };
  }

  return {
    user,
    actor: user.email || user.id,
    unauthorized: null,
  };
}
