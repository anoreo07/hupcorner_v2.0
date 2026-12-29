import Link from 'next/link';
import { Subject } from '@/types/database';
import { ChevronRight } from 'lucide-react';

interface SubjectCardProps {
  subject: Subject;
}

export function SubjectCard({ subject }: SubjectCardProps) {
  return (
    <Link href={`/subjects/${subject.id}`}>
      <article className="card p-6 h-full flex flex-col justify-between group">
        <div className="flex-1">
          <h3 className="font-serif text-heading-4 font-bold text-ink line-clamp-2 transition-colors duration-200 group-hover:text-red">
            {subject.name}
          </h3>
        </div>
        <div className="flex items-center justify-between pt-4 mt-5 border-t border-ink/20">
          <span className="font-mono text-meta uppercase tracking-[0.15em] text-ink-lighter transition-colors duration-200 group-hover:text-ink">
            Xem chi tiết
          </span>
          <ChevronRight
            size={16}
            strokeWidth={1.5}
            className="text-ink-lighter transition-colors duration-200 group-hover:text-ink"
          />
        </div>
      </article>
    </Link>
  );
}
