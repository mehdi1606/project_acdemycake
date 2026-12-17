import api from './axios.config';

export type TrLang = 'en' | 'fr' | 'ar';

/** One translation of a text: who made it is told by `reviewed` (a person checked it). */
export interface TrVersion {
  text: string | null;
  reviewed: boolean;
}

/** One text of the course (title, a lesson's text…) with its other-language versions. */
export interface TrItem {
  key: string;
  label: string;
  source: string;
  sourceLang: TrLang;
  versions: Partial<Record<TrLang, TrVersion>>;
}

export interface CourseTranslations {
  courseId: string;
  courseTitle: string;
  items: TrItem[];
}

export interface TrChange {
  key: string;
  lang: TrLang;
  /** Empty = remove the correction; the machine translates again. */
  text: string;
}

const d = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const courseTranslationService = {
  get: (courseId: string) => d<CourseTranslations>(api.get(`/course-translations/${courseId}`)),
  save: (courseId: string, changes: TrChange[]) =>
    d<{ saved: number }>(api.put(`/course-translations/${courseId}`, { changes })),
};
