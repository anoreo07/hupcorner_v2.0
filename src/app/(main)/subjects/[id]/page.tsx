import { getSubjectById, getDocumentsBySubject } from '@/lib/supabase';
import { metaObject } from '@/config/site.config';
import { notFound } from 'next/navigation';
import SubjectDetailClient from './subject-detail-client';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const subject = await getSubjectById(id);
  if (!subject) return metaObject('Subject not found');
  return metaObject(subject.name);
}

export default async function SubjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [subject, documents] = await Promise.all([
    getSubjectById(id),
    getDocumentsBySubject(id),
  ]);

  if (!subject) notFound();

  const nonOutlineDocs = documents.filter((doc) => doc.document_type !== 'OUTLINE');

  return <SubjectDetailClient subject={subject} documents={nonOutlineDocs} />;
}
