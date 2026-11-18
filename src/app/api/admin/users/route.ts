import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/server-db';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import {
  parseSafeJsonBody,
  sanitizeEmail,
  sanitizeString,
  sanitizeOptionalString,
  sanitizeUuid,
  sanitizeEnum,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const ALLOWED_ADMIN_ROLES = ['super_admin', 'focal_officer', 'viewer'] as const;

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminRead',
    'admin-users-get'
  );
  if (blocked) return blocked;

  const { user, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const profiles = await queryDb(`
      SELECT 
        id, full_name, email, position_title, role, is_active, last_login_at, created_at, updated_at
      FROM admin_profiles
      ORDER BY 
        CASE WHEN role = 'super_admin' THEN 1 WHEN role = 'focal_officer' THEN 2 ELSE 3 END,
        full_name ASC
    `);

    return NextResponse.json(
      { success: true, data: profiles, currentUser: user },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching admin profiles');
  }
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-users-post'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const email = sanitizeEmail(body.email, true);
    const full_name = sanitizeString(body.full_name, 160, 'Full Name');
    const position_title =
      sanitizeOptionalString(body.position_title, 120, 'Position Title') ||
      'TESD Specialist';
    const role = sanitizeEnum(
      body.role,
      ALLOWED_ADMIN_ROLES,
      'focal_officer',
      'Role'
    );

    if (!full_name) {
      return NextResponse.json(
        { success: false, error: 'Email and Full Name are required.' },
        { status: 400, headers: rateHeaders }
      );
    }

    const existing = await queryDb('SELECT id FROM auth.users WHERE email = $1', [email]);
    let userId = existing[0]?.id;
    let generatedTempPassword: string | null = null;

    if (!userId) {
      generatedTempPassword = `${crypto.randomBytes(12).toString('base64url')}!A1`;
      const newUser = await queryDb(
        `INSERT INTO auth.users (
          id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_sso_user, is_anonymous
        ) VALUES (
          gen_random_uuid(), 'authenticated', 'authenticated', $1, crypt($2, gen_salt('bf')), NOW(),
          '{"provider":"email","providers":["email"]}', $3, NOW(), NOW(), FALSE, FALSE
        ) RETURNING id`,
        [email, generatedTempPassword, JSON.stringify({ full_name, position_title, role })]
      );
      userId = newUser[0].id;
    }

    const profile = await queryDb(
      `INSERT INTO admin_profiles (id, full_name, email, position_title, role, is_active)
       VALUES ($1::uuid, $2, $3, $4, $5, TRUE)
       ON CONFLICT (id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         position_title = EXCLUDED.position_title,
         role = EXCLUDED.role,
         is_active = TRUE,
         updated_at = NOW()
       RETURNING *`,
      [userId, full_name, email, position_title, role]
    );

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actor,
        'INVITE_ADMIN_USER',
        'admin_profiles',
        userId,
        JSON.stringify({ email, role, position_title }),
      ]
    );

    return NextResponse.json(
      {
        success: true,
        data: profile[0],
        ...(generatedTempPassword ? { temporaryPassword: generatedTempPassword } : {}),
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error inviting admin user');
  }
}

export async function PATCH(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-users-patch'
  );
  if (blocked) return blocked;

  const { user, actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await parseSafeJsonBody(request);
    const id = sanitizeUuid(body.id, 'User ID', true)!;
    const role =
      body.role !== undefined
        ? sanitizeEnum(body.role, ALLOWED_ADMIN_ROLES, undefined, 'Role')
        : null;
    const is_active =
      typeof body.is_active === 'boolean' ? body.is_active : null;
    const position_title =
      body.position_title !== undefined
        ? sanitizeOptionalString(body.position_title, 120, 'Position Title')
        : null;

    const isSelfLoginPing =
      user?.id === id &&
      role === null &&
      is_active === null &&
      position_title === null;

    const updated = await queryDb(
      `UPDATE admin_profiles SET
        role = COALESCE($2, role),
        is_active = COALESCE($3, is_active),
        position_title = COALESCE($4, position_title),
        last_login_at = CASE WHEN $5::boolean THEN NOW() ELSE last_login_at END,
        updated_at = NOW()
      WHERE id = $1::uuid
      RETURNING *`,
      [id, role, is_active, position_title, isSelfLoginPing]
    );

    if (!isSelfLoginPing) {
      await queryDb(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id, metadata)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          actor,
          'UPDATE_ADMIN_ROLE',
          'admin_profiles',
          id,
          JSON.stringify({ role, is_active, position_title }),
        ]
      );
    }

    return NextResponse.json(
      { success: true, data: updated[0] },
      { headers: rateHeaders }
    );
  } catch (error) {
    return handleApiError(error, 'Error updating admin profile');
  }
}

export async function DELETE(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'adminWrite',
    'admin-users-delete'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  try {
    const { searchParams } = new URL(request.url);
    const id = sanitizeUuid(searchParams.get('id'), 'User ID', true)!;

    await queryDb(
      `UPDATE admin_profiles SET is_active = FALSE, updated_at = NOW() WHERE id = $1::uuid`,
      [id]
    );

    await queryDb(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, target_record_id)
       VALUES ($1, $2, $3, $4)`,
      [actor, 'DEACTIVATE_ADMIN_USER', 'admin_profiles', id]
    );

    return NextResponse.json({ success: true }, { headers: rateHeaders });
  } catch (error) {
    return handleApiError(error, 'Error deactivating user');
  }
}
