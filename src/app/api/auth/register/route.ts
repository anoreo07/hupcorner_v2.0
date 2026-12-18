import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

function db() {
  return getSupabaseAdmin().from('users') as any;
}

function isSafeHttpUrl(url: unknown): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawEmail = body?.email;
    const password = body?.password;
    const rawName = body?.name;
    const rawUsername = body?.username;
    const rawDescription = body?.description;
    const verification = body?.verification;

    if (
      typeof rawEmail !== 'string' ||
      typeof password !== 'string' ||
      typeof rawName !== 'string' ||
      typeof rawUsername !== 'string'
    ) {
      return NextResponse.json({ error: 'Vui lòng điền đầy đủ thông tin hợp lệ' }, { status: 400 });
    }

    const email = rawEmail.trim().toLowerCase();
    const name = rawName.trim();
    const username = rawUsername.trim();
    const description =
      typeof rawDescription === 'string' && rawDescription.trim()
        ? rawDescription.trim().slice(0, 500)
        : null;

    if (!email || !password || !name || !username) {
      return NextResponse.json({ error: 'Vui lòng điền đầy đủ thông tin' }, { status: 400 });
    }

    if (password.length < 8 || password.length > 72) {
      return NextResponse.json({ error: 'Mật khẩu phải từ 8 đến 72 ký tự' }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: 'Email không hợp lệ' }, { status: 400 });
    }

    if (username.length < 3 || username.length > 32) {
      return NextResponse.json({ error: 'Username phải từ 3 đến 32 ký tự' }, { status: 400 });
    }

    const usernameRegex = /^[a-zA-Z0-9_]+$/;
    if (!usernameRegex.test(username)) {
      return NextResponse.json({ error: 'Username chỉ được chứa chữ cái, số và dấu gạch dưới' }, { status: 400 });
    }

    const { data: existingEmail } = await db()
      .select('id')
      .ilike('email', email)
      .maybeSingle();
    if (existingEmail) {
      return NextResponse.json({ error: 'Email đã được sử dụng' }, { status: 409 });
    }

    const { data: existingUsername } = await db()
      .select('id')
      .eq('username', username)
      .maybeSingle();
    if (existingUsername) {
      return NextResponse.json({ error: 'Username đã được sử dụng' }, { status: 409 });
    }

    const password_hash = await bcrypt.hash(password, 12);

    const { data: user, error } = await db()
      .insert({
        email,
        password_hash,
        name,
        username,
        description,
        role: 'USER',
      })
      .select('id, email, name, username, role')
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: 'Email hoặc username đã được sử dụng' }, { status: 409 });
      }
      console.error('Register error:', error);
      return NextResponse.json({ error: 'Không thể tạo tài khoản' }, { status: 500 });
    }

    // Optional atomic student verification submission during registration
    if (verification && typeof verification === 'object') {
      const fullName = typeof verification.full_name === 'string' ? verification.full_name.trim() : name;
      const studentId = typeof verification.student_id === 'string' ? verification.student_id.trim() : '';
      const idCardImage = isSafeHttpUrl(verification.id_card_image)
        ? String(verification.id_card_image).trim()
        : null;

      if (studentId) {
        const supabase = getSupabaseAdmin();
        const { error: verError } = await (supabase.from('student_verifications') as any).insert({
          user_id: user.id,
          full_name: fullName || name,
          student_id: studentId,
          id_card_image: idCardImage,
        });
        if (verError) {
          console.error('Student verification insert error during registration:', verError);
        }
      }
    }

    return NextResponse.json(
      {
        id: user.id,
        email: user.email,
        name: user.name,
        username: user.username,
        role: user.role,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Register error:', error);
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
