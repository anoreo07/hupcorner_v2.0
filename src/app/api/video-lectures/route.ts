import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isAdminRole, isPharmacyOrAdmin, isValidUuid } from '@/lib/auth-helpers';
import { isValidYoutubeUrl } from '@/lib/youtube';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }
    const user = session.user as any;
    if (!isPharmacyOrAdmin(user.role)) {
      return NextResponse.json({ error: 'Chỉ sinh viên Dược mới có thể xem bài giảng' }, { status: 403 });
    }

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data, error } = await supabaseAdmin
      .from('video_lectures')
      .select('*')
      .eq('status', 'APPROVED')
      .order('created_at', { ascending: false });

    if (error) {
      // Graceful fallback if moderation column migration hasn't been applied yet
      if (error.code === '42703') {
        const legacy = await supabaseAdmin
          .from('video_lectures')
          .select('*')
          .order('created_at', { ascending: false });
        return NextResponse.json(legacy.data || [], { headers: { 'Cache-Control': 'no-store' } });
      }
      return NextResponse.json({ error: 'Không thể tải danh sách bài giảng' }, { status: 500 });
    }

    return NextResponse.json(data || [], { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const user = session.user as any;
    if (!isPharmacyOrAdmin(user.role)) {
      return NextResponse.json({ error: 'Chỉ sinh viên Dược mới có thể đăng bài giảng' }, { status: 403 });
    }

    const body = await request.json();
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const youtubeUrl = typeof body?.youtube_url === 'string' ? body.youtube_url.trim() : '';
    const lecturerName = typeof body?.lecturer_name === 'string' && body.lecturer_name.trim() ? body.lecturer_name.trim().slice(0, 150) : null;
    const subjectName = typeof body?.subject_name === 'string' && body.subject_name.trim() ? body.subject_name.trim().slice(0, 200) : null;
    const subjectCode = typeof body?.subject_code === 'string' && body.subject_code.trim() ? body.subject_code.trim().slice(0, 50) : null;
    const description = typeof body?.description === 'string' && body.description.trim() ? body.description.trim().slice(0, 2000) : null;
    const majorId = isValidUuid(body?.major_id) ? body.major_id : null;

    if (!title || !youtubeUrl) {
      return NextResponse.json({ error: 'Vui lòng điền tiêu đề và đường dẫn bài giảng' }, { status: 400 });
    }

    if (!isValidYoutubeUrl(youtubeUrl)) {
      return NextResponse.json({ error: 'Đường dẫn YouTube không hợp lệ' }, { status: 400 });
    }

    const isAdmin = isAdminRole(user.role);
    const submitterId = isValidUuid(user.id) ? user.id : null;
    const uploaderName = typeof user.name === 'string' && user.name.trim() ? user.name.trim().slice(0, 120) : null;
    const nowIso = new Date().toISOString();

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { data, error } = await supabaseAdmin
      .from('video_lectures')
      .insert({
        title: title.slice(0, 300),
        youtube_url: youtubeUrl,
        lecturer_name: lecturerName,
        subject_name: subjectName,
        subject_code: subjectCode,
        description,
        major_id: majorId,
        status: isAdmin ? 'APPROVED' : 'PENDING',
        user_id: submitterId,
        uploader_name: uploaderName,
        reviewed_by: isAdmin ? submitterId : null,
        reviewed_at: isAdmin ? nowIso : null,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '42703') {
        return NextResponse.json(
          { error: 'Hệ thống kiểm duyệt bài giảng đang chờ cập nhật cơ sở dữ liệu. Vui lòng thử lại sau.' },
          { status: 503 }
        );
      }
      console.error('Create video lecture error:', error);
      return NextResponse.json({ error: 'Không thể gửi bài giảng' }, { status: 500 });
    }

    return NextResponse.json(
      {
        ...data,
        requiresApproval: !isAdmin,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Lỗi máy chủ nội bộ' }, { status: 500 });
  }
}
