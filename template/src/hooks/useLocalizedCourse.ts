/**
 * useLocalizedCourse
 *
 * Course title/description in the active UI language. The server already sends
 * them translated for the visitor's language (Accept-Language): a translation
 * typed in the course form wins, then a reviewed or machine translation made by
 * the platform's own translator. The short description comes as
 * `shortDescriptionTr` when it needed translating. Nothing is translated in the
 * browser any more.
 */

export interface LocalizedContent {
  title: string;
  description: string;
  shortDescription: string;
}

export interface LocalizableCourse {
  id: string;
  title: string;
  description?: string;
  shortDescription?: string;
  shortDescriptionTr?: string | null;
  language?: string;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function useLocalizedCourse(course: LocalizableCourse | null | undefined, _lang?: string): LocalizedContent {
  if (!course) return { title: '', description: '', shortDescription: '' };
  return {
    title: course.title || '',
    description: course.description || '',
    shortDescription: course.shortDescriptionTr || course.shortDescription || '',
  };
}
