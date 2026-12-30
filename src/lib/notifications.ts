import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/auth-helpers';

export type UserNotificationType =
  | 'VERIFICATION_PENDING'
  | 'VERIFICATION_APPROVED'
  | 'VERIFICATION_REJECTED'
  | 'DOCUMENT_UPLOAD_SUCCESS'
  | 'DOCUMENT_UPLOAD_FAILED'
  | 'DOCUMENT_APPROVED'
  | 'DOCUMENT_REJECTED'
  | 'DOCUMENT_DELETED'
  | 'DOCUMENT_UPDATED'
  | 'VIDEO_APPROVED'
  | 'VIDEO_REJECTED'
  | 'VIDEO_DELETED'
  | 'VIDEO_UPDATED'
  | 'FORUM_LIKE'
  | 'FORUM_COMMENT'
  | 'FORUM_THREAD_DELETED'
  | 'FORUM_COMMENT_DELETED';

interface CreateNotificationInput {
  userId: string | null | undefined;
  type: UserNotificationType;
  title: string;
  message: string;
  link?: string | null;
  actorName?: string | null;
}

/**
 * Inserts a personal notification for a user.
 * Fails gracefully if the migration hasn't been applied yet so core flows never break.
 */
export async function createUserNotification(input: CreateNotificationInput): Promise<void> {
  try {
    if (!isValidUuid(input.userId)) return;

    const supabaseAdmin = getSupabaseAdmin() as any;
    const { error } = await supabaseAdmin.from('user_notifications').insert({
      user_id: input.userId,
      type: input.type,
      title: input.title.slice(0, 200),
      message: input.message.slice(0, 500),
      link: input.link || null,
      actor_name: input.actorName || null,
    });

    if (error && error.code !== '42P01') {
      console.error('Create user notification error:', error);
    }
  } catch (err) {
    console.error('Create user notification exception:', err);
  }
}
