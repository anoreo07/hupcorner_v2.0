import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { createUserNotification } from '@/lib/notifications';

const ALLOWED_CARD_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const MAX_CARD_FILE_SIZE = 5 * 1024 * 1024;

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
    const contentType = request.headers.get('content-type') || '';

    let rawEmail: unknown;
    let password: unknown;
    let rawName: unknown;
    let rawUsername: unknown;
    let rawDescription: unknown;
    let wantsVerification = false;
    let verFullName = '';
    let verStudentId = '';
    let verCardUrl: string | null = null;
    let verCardFile: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      rawEmail = formData.get('email');
      password = formData.get('password');
      rawName = formData.get('name');
      rawUsername = formData.get('username');
      rawDescription = formData.get('description');
      wantsVerification = formData.get('is_pharmacy_student') === 'true';
      verFullName = String(formData.get('student_full_name') || '').trim();
      verStudentId = String(formData.get('student_id') || '').trim();
      const uploaded = formData.get('student_card_file');
      if (uploaded instanceof File && uploaded.size > 0) {
        verCardFile = uploaded;
      }
    } else {
      const body = await request.json();
      rawEmail = body?.email;
      password = body?.password;
      rawName = body?.name;
      rawUsername = body?.username;
      rawDescription = body?.description;
      if (body?.verification && typeof body.verification === 'object') {
        wantsVerification = true;
        verFullName = typeof body.verification.full_name === 'string' ? body.verification.full_name.trim() : '';
        verStudentId = typeof body.verification.student_id === 'string' ? body.verification.student_id.trim() : '';
        if (isSafeHttpUrl(body.verification.id_card_image)) {
          verCardUrl = String(body.verification.id_card_image).trim();
        }
      }
    }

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

    // Validate student card file BEFORE creating user account
    if (wantsVerification) {
      if (!verStudentId) {
        return NextResponse.json({ error: 'Vui lòng nhập mã sinh viên' }, { status: 400 });
      }
      if (verCardFile) {
        if (!ALLOWED_CARD_MIME_TO_EXT[verCardFile.type]) {
          return NextResponse.json(
            { error: 'Ảnh thẻ sinh viên chỉ hỗ trợ định dạng JPG, PNG, WEBP hoặc GIF' },
            { status: 400 }
          );
        }
        if (verCardFile.size > MAX_CARD_FILE_SIZE) {
          return NextResponse.json(
            { error: 'Ảnh thẻ sinh viên tối đa 5MB' },
            { status: 400 }
          );
        }
      } else if (!verCardUrl) {
        return NextResponse.json(
          { error: 'Vui lòng tải lên ảnh thẻ sinh viên để admin xét duyệt' },
          { status: 400 }
        );
      }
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

    // Upload student ID card & insert verification record
    if (wantsVerification) {
      const supabase = getSupabaseAdmin();
      let storedCardRef: string | null = verCardUrl;

      if (verCardFile) {
        const bucketName = 'student-cards';
        const { data: bucket } = await supabase.storage.getBucket(bucketName);
        if (!bucket) {
          const { error: bucketError } = await supabase.storage.createBucket(bucketName, {
            public: false,
            allowedMimeTypes: Object.keys(ALLOWED_CARD_MIME_TO_EXT),
            fileSizeLimit: MAX_CARD_FILE_SIZE,
          });
          if (bucketError && !String(bucketError.message).toLowerCase().includes('already exists')) {
            console.error('Create student-cards bucket error:', bucketError);
          }
        }

        const safeExt = ALLOWED_CARD_MIME_TO_EXT[verCardFile.type] || 'jpg';
        const storagePath = `${user.id}/card-${Date.now()}.${safeExt}`;
        const fileBuffer = Buffer.from(await verCardFile.arrayBuffer());

        const { error: uploadError } = await supabase.storage
          .from(bucketName)
          .upload(storagePath, fileBuffer, {
            upsert: true,
            contentType: verCardFile.type,
          });

        if (uploadError) {
          console.error('Upload student card error:', uploadError);
          // Roll back created user so user can retry cleanly without hitting 409
          await db().delete().eq('id', user.id);
          return NextResponse.json(
            { error: 'Không thể tải ảnh thẻ sinh viên lên. Vui lòng thử lại.' },
            { status: 500 }
          );
        }

        storedCardRef = `storage:${storagePath}`;
      }

      const { error: verError } = await (supabase.from('student_verifications') as any).insert({
        user_id: user.id,
        full_name: verFullName || name,
        student_id: verStudentId,
        id_card_image: storedCardRef,
      });

      if (verError) {
        console.error('Student verification insert error during registration:', verError);
      } else {
        await createUserNotification({
          userId: user.id,
          type: 'VERIFICATION_PENDING',
          title: 'Hồ sơ Sinh viên Dược đang chờ duyệt',
          message:
            'Yêu cầu chứng minh Sinh viên Dược của bạn đã được gửi tới Admin. Trong lúc chờ duyệt, bạn vẫn có thể sử dụng đầy đủ tính năng của sinh viên thường.',
          link: '/profile',
        });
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
