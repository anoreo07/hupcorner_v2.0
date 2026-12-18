import { getDocumentById, getRelatedDocuments } from '@/lib/supabase';
import { metaObject } from '@/config/site.config';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth-options';
import { isAdminRole } from '@/lib/auth-helpers';
import DocumentDetailClient from './document-detail-client';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const document = await getDocumentById(id);
  if (!document) return metaObject('Document not found');
  if (document.status !== 'APPROVED') {
    const session = await getServerSession(authOptions);
    if (!session || !isAdminRole((session.user as any)?.role)) {
      return metaObject('Document not found');
    }
  }
  return metaObject(document.title);
}

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const document = await getDocumentById(id);
  if (!document) notFound();

  if (document.status !== 'APPROVED') {
    const session = await getServerSession(authOptions);
    if (!session || !isAdminRole((session.user as any)?.role)) {
      notFound();
    }
  }

  const relatedDocuments = await getRelatedDocuments(document);
  return <DocumentDetailClient document={document} relatedDocuments={relatedDocuments} />;
}
