-- ============================================================================
-- HUP Corner — Review & Replace "Đa khoa" labels with "Khác" (MANUAL REVIEW)
-- Run Step 1 first to inspect whether any rows actually contain "Đa khoa".
-- Only execute Step 2 if Step 1 returns rows you want to normalize.
-- ============================================================================

-- Step 1: Inspection queries (read-only)
SELECT id, code, name
FROM public.majors
WHERE name ILIKE '%Đa khoa%';

SELECT id, title, faculty, subject_name
FROM public.documents
WHERE faculty ILIKE '%Đa khoa%'
   OR subject_name ILIKE '%Đa khoa%';

-- Step 2: Optional normalization updates (uncomment after reviewing Step 1)
-- BEGIN;
--
-- UPDATE public.majors
-- SET name = 'Khác'
-- WHERE TRIM(name) ILIKE 'Đa khoa';
--
-- UPDATE public.documents
-- SET faculty = 'Khác'
-- WHERE TRIM(faculty) ILIKE 'Đa khoa';
--
-- COMMIT;
