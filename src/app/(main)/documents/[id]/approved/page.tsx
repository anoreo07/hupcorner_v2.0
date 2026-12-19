import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { getDocumentById } from '@/lib/supabase';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { isAdminRole } from '@/lib/auth-helpers';
import { metaObject } from '@/config/site.config';
import ApprovedThankYouClient from './approved-thank-you-client';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const document = await getDocumentById(id);
  if (!document) return metaObject('Không tìm thấy tài liệu');
  return metaObject(`Cảm ơn đóng góp — ${document.title}`);
}

export default async function DocumentApprovedThankYouPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const document = await getDocumentById(id);
  if (!document) notFound();

  const session = await getServerSession(authOptions);
  const isAdmin = isAdminRole((session?.user as any)?.role);

  if (document.status !== 'APPROVED' && !isAdmin) {
    notFound();
  }

  let recipientName = document.uploader_name?.trim() || '';
  if (!recipientName && document.user_id) {
    try {
      const supabaseAdmin = getSupabaseAdmin() as any;
      const { data: userRow } = await supabaseAdmin
        .from('users')
        .select('name, username')
        .eq('id', document.user_id)
        .maybeSingle();
      recipientName = userRow?.name || userRow?.username || '';
    } catch {
      // fallback below
    }
  }
  if (!recipientName && session?.user?.name) {
    recipientName = session.user.name;
  }
  if (!recipientName) {
    recipientName = 'bạn';
  }

  return <ApprovedThankYouClient document={document} recipientName={recipientName} />;
}
