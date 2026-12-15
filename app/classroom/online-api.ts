'use client';
// Online classes in Supabase (migration 20261201090000_robotics_online_classes.sql).
// Teachers use the tables through row-level security; students only call the code/token RPCs.
import { roboticsClient } from '../../lib/robotics/supabase';
import { catalog, platforms, type CourseId, type PlatformId } from '../online/model';

export type CloudClass = { id: string; code: string; name: string; course: CourseId; lesson: number; platform: PlatformId; roster: string[]; open: boolean; notice: string; timer_end: string | null };
export type CloudStudent = { id: string; name: string; joined_at: string; seen_at: string; help_at: string | null; help_note: string };
export type CloudWork = { id: string; student_id: string; lesson: number; code: string; updated_at: string; submitted: boolean; feedback: string; stars: number; reviewed_at: string | null };
export type Preview = { name: string; course: CourseId; lesson: number; platform: PlatformId; roster: string[] };
export type MyWork = { lesson: number; code: string; updated_at: string; submitted: boolean; feedback: string; stars: number };
export type Me = { student: string; code: string; name: string; course: CourseId; lesson: number; platform: PlatformId; open: boolean; notice: string; timer_end: string | null; help: boolean; work: MyWork[] };

const MESSAGES: Record<string, string> = {
  ROBOTICS_SIGN_IN_REQUIRED: 'Cần đăng nhập tài khoản giáo viên để mở lớp online.',
  ROBOTICS_CLASS_LIMIT: 'Tài khoản đã có 100 lớp online. Xoá bớt lớp cũ rồi thử lại.',
  ROBOTICS_CLASS_NOT_FOUND: 'Không tìm thấy lớp với mã này, hoặc lớp đã đóng.',
  ROBOTICS_INVALID_NAME: 'Tên cần từ 1 đến 60 ký tự.',
  ROBOTICS_CLASS_FULL: 'Lớp đã đủ 200 học viên.',
  ROBOTICS_NOT_JOINED: 'Phiên vào lớp đã hết (có thể em vừa vào lớp trên máy khác). Vào lại lớp nhé.',
  ROBOTICS_CLASS_CLOSED: 'Giáo viên đã đóng lớp, chưa lưu được bài.',
  ROBOTICS_EGRESS_QUOTA: 'Máy chủ đang tạm giới hạn. Thử lại sau vài phút.',
};
export function errorText(e: unknown) {
  const raw = e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  const key = Object.keys(MESSAGES).find(k => raw.includes(k));
  return key ? MESSAGES[key] : /fetch|network/i.test(raw) ? 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' : raw;
}
async function run<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p; if (error) throw error; return data;
}

export const joinLink = (code: string, name?: string) => `${typeof window === 'undefined' ? '' : window.location.origin}/classroom/join?code=${code}${name ? '&name=' + encodeURIComponent(name) : ''}`;
export const ago = (iso: string) => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); return s < 45 ? 'vừa xong' : s < 3600 ? `${Math.round(s / 60)} phút trước` : s < 86400 ? `${Math.round(s / 3600)} giờ trước` : new Date(iso).toLocaleDateString('vi-VN'); };
export const ONLINE_MS = 90_000;
export const formatCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
export const cleanCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[IO01]/g, '').slice(0, 6);
export const lessonsOf = (course: CourseId) => catalog.courses[course] ?? [];
export const lessonTitle = (course: CourseId, lesson: number) => lessonsOf(course)[lesson - 1]?.title ?? `Buổi ${lesson}`;
export const platformName = (id: PlatformId) => platforms.find(p => p.id === id)?.name ?? id;

// ---- teacher ----
export const createClass = (name: string, roster: string[], platform: PlatformId, course: CourseId, lesson: number) =>
  run<CloudClass>(roboticsClient().rpc('robotics_create_class', { p_name: name, p_roster: roster, p_platform: platform, p_course: course, p_lesson: lesson }) as unknown as PromiseLike<{ data: CloudClass; error: unknown }>);
export async function loadClass(id: string) {
  const db = roboticsClient();
  const [cls, students, work] = await Promise.all([
    run(db.from('robotics_classes').select('id,code,name,course,lesson,platform,roster,open,notice,timer_end').eq('id', id).maybeSingle()),
    run(db.from('robotics_class_students').select('id,name,joined_at,seen_at,help_at,help_note').eq('class_id', id).order('name')),
    run(db.from('robotics_class_work').select('id,student_id,lesson,code,updated_at,submitted,feedback,stars,reviewed_at').eq('class_id', id)),
  ]);
  return { cls: cls as CloudClass | null, students: (students ?? []) as CloudStudent[], work: (work ?? []) as CloudWork[] };
}
export const updateClass = (id: string, patch: Partial<Pick<CloudClass, 'lesson' | 'course' | 'platform' | 'open' | 'roster' | 'name' | 'notice' | 'timer_end'>>) =>
  run(roboticsClient().from('robotics_classes').update(patch).eq('id', id));
export const deleteClass = (id: string) => run(roboticsClient().from('robotics_classes').delete().eq('id', id));
export const reviewWork = (id: string, stars: number, feedback: string) => run(roboticsClient().from('robotics_class_work').update({ stars, feedback, reviewed_at: new Date().toISOString() }).eq('id', id));
export const clearHelp = (studentId: string) => run(roboticsClient().from('robotics_class_students').update({ help_at: null, help_note: '' }).eq('id', studentId));
export const removeStudent = (id: string) => run(roboticsClient().from('robotics_class_students').delete().eq('id', id));

// ---- student ----
const TOKENS = 'mindx-class-tokens';
export function savedToken(code: string): string | null { try { return (JSON.parse(localStorage.getItem(TOKENS) || '{}') as Record<string, string>)[code] ?? null; } catch { return null; } }
export function rememberToken(code: string, token: string | null) {
  try { const all = JSON.parse(localStorage.getItem(TOKENS) || '{}') as Record<string, string>; if (token) all[code] = token; else delete all[code]; localStorage.setItem(TOKENS, JSON.stringify(all)); } catch { /* storage blocked */ }
}
export const previewClass = (code: string) => run<Preview | null>(roboticsClient().rpc('robotics_class_preview', { p_code: code }) as unknown as PromiseLike<{ data: Preview | null; error: unknown }>);
export const joinClass = (code: string, name: string) => run<{ token: string; code: string }>(roboticsClient().rpc('robotics_class_join', { p_code: code, p_name: name }) as unknown as PromiseLike<{ data: { token: string; code: string }; error: unknown }>);
export const classMe = (token: string) => run<Me | null>(roboticsClient().rpc('robotics_class_me', { p_token: token }) as unknown as PromiseLike<{ data: Me | null; error: unknown }>);
export const saveWork = (token: string, lesson: number, code: string, submit = false) => run<{ updated_at: string; submitted: boolean }>(roboticsClient().rpc('robotics_class_save_work', { p_token: token, p_lesson: lesson, p_code: code, p_submit: submit }) as unknown as PromiseLike<{ data: { updated_at: string; submitted: boolean }; error: unknown }>);
export const raiseHand = (token: string, on: boolean, note = '') => run(roboticsClient().rpc('robotics_class_help', { p_token: token, p_on: on, p_note: note }) as unknown as PromiseLike<{ data: null; error: unknown }>);
