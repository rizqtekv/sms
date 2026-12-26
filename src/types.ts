export type UserRole = 'admin' | 'teacher' | 'accountant';

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  staff_id: number | null;
}

export interface SchoolSettings {
  school_name: string;
  tagline: string;
  dedication_note: string;
  principal_name: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  affiliation_code: string;
  academic_year: string;
  currency_symbol: string;
  receipt_prefix: string;
  admission_prefix: string;
  passing_percent: string;
  sections: string;
  school_logo_data?: string;
}

export interface Student {
  id: number;
  admission_no: string;
  roll_no: number;
  full_name: string;
  class_num: number;
  section: string;
  stream: string;
  gender: string;
  dob: string;
  blood_group: string;
  guardian_name: string;
  guardian_relation: string;
  guardian_phone: string;
  guardian_email: string;
  address: string;
  admission_date: string;
  status: 'active' | 'alumni' | 'transferred';
  notes: string;
  photo_data?: string;
  fee_billed?: number;
  fee_paid?: number;
  fee_due?: number;
  attendance_pct?: number;
}

export interface StaffMember {
  id: number;
  employee_code: string;
  full_name: string;
  designation: string;
  department: string;
  qualification: string;
  subjects_taught: string;
  phone: string;
  email: string;
  joining_date: string;
  monthly_salary: number;
  class_teacher_of: string;
  status: 'active' | 'on_leave' | 'inactive';
  address: string;
}

export interface Subject {
  id: number;
  name: string;
  code: string;
  class_group: string;
  max_marks: number;
  pass_marks: number;
  is_optional: number;
}

export interface Exam {
  id: number;
  name: string;
  term: string;
  academic_year: string;
  start_date: string;
  end_date: string;
  max_marks_override: number | null;
  status: 'upcoming' | 'ongoing' | 'published';
  students_graded?: number;
}

export interface TimetableSlot {
  id: number;
  class_num: number;
  section: string;
  day_of_week: string;
  period_no: number;
  subject_name: string;
  teacher_id: number | null;
  teacher_name?: string;
}

export type PageId =
  | 'dashboard'
  | 'students'
  | 'attendance'
  | 'exams'
  | 'tests'
  | 'notices'
  | 'documents'
  | 'fees'
  | 'staff'
  | 'timetable'
  | 'logs'
  | 'settings';
