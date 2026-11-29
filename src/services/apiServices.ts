import { api, type QueryParams } from './api';
import type {
  AdviceHistory,
  AlertThreshold,
  CareAlert,
  CaseloadRow,
  Category,
  Checklist,
  Completion,
  Compliance,
  DailyLog,
  Doctor,
  Exercise,
  FoodRefItem,
  DietPlan,
  Id,
  InvestigationGridRow,
  InvestigationResult,
  InvestigationTest,
  InvitationStatus,
  LoginCode,
  LoginCodeRequest,
  MedicalFields,
  MealDay,
  MealHistoryDay,
  MealSlot,
  MedicalProfile,
  Page,
  Patient,
  PatientScope,
  Plan,
  Profile,
  SavedAlert,
  Target,
  Trend,
  Triage,
  TrendPeriod,
  VitalAlert,
  VitalType,
  VitalTypeDef,
  ReadingValue,
} from '../types/api';

export { authService } from './authService';

type ListParams = { q?: string; active?: 'true' | 'false' | 'all'; limit?: number; cursor?: string };
type Range = { from?: string; to?: string };
type Paged = { limit?: number; cursor?: string };
/** clinicalNotes: doctors only (a patient sending it gets 403). */
export type MedicalUpdate = Partial<MedicalFields> & { clinicalNotes?: string | null; patientAdvice?: string | null; version: number };

// ---------- Auth API ----------

export const profileService = {
  getMine: () => api.get<Profile>('/users/me/profile'),
  updateMine: (data: { name?: string; phone?: string | null; timeZone?: string; specialization?: string | null; preferredLanguage?: 'en' | 'hi' }) =>
    api.patch<Profile>('/users/me/profile', data),
  getMyMedical: () => api.get<MedicalProfile>('/patients/me/medical-profile'),
  updateMyMedical: (data: MedicalUpdate) => api.patch<MedicalProfile>('/patients/me/medical-profile', data),
  getMyAdviceHistory: () => api.get<AdviceHistory>('/patients/me/medical-profile/advice-history'),
};

export const patientService = {
  /** Doctor: linked patients only (their own id is linked automatically). Admin: doctorIds required. */
  register: (data: { name: string; phone: string; email?: string; timeZone?: string; doctorIds?: Id[] }) =>
    api.post<Patient & { invitation: InvitationStatus }>('/patients', data),
  /** Doctor: `scope` all (default) or only patients linked to them. */
  list: (params: ListParams & { doctorId?: Id; scope?: PatientScope } = {}) => api.get<Page<Patient>>('/patients', params),
  get: (id: Id) => api.get<Patient>(`/patients/${id}`),
  /** `active` is admin-only. */
  update: (id: Id, data: { name?: string; phone?: string | null; timeZone?: string; active?: boolean }) =>
    api.patch<Patient>(`/patients/${id}`, data),
  setDoctors: (id: Id, doctorIds: Id[]) => api.put<Patient>(`/patients/${id}/doctors`, { doctorIds }),
  /** Doctor: add or remove this patient from "My patients" (who gets their alerts). Removing the last doctor: 409 LAST_DOCTOR. */
  linkMe: (id: Id) => api.put<Patient>(`/patients/${id}/doctors/me`),
  unlinkMe: (id: Id) => api.delete<Patient>(`/patients/${id}/doctors/me`),
  /** Doctor: a one-time sign-in code to pass on to the patient. */
  createLoginCode: (id: Id) => api.post<LoginCode>(`/patients/${id}/login-code`),
  getMedical: (id: Id) => api.get<MedicalProfile>(`/patients/${id}/medical-profile`),
  updateMedical: (id: Id, data: MedicalUpdate) => api.patch<MedicalProfile>(`/patients/${id}/medical-profile`, data),
  getAdviceHistory: (id: Id) => api.get<AdviceHistory>(`/patients/${id}/medical-profile/advice-history`),
};

export const loginCodeService = {
  /** Doctor: patients waiting for a sign-in code. */
  listRequests: () => api.get<{ data: LoginCodeRequest[] }>('/doctor/login-code-requests').then((r) => r.data),
};

export const doctorService = {
  register: (data: { name: string; email: string; phone?: string | null; specialization?: string | null }) =>
    api.post<Doctor & { invitation: InvitationStatus }>('/doctors', data),
  list: (params: ListParams = {}) => api.get<Page<Doctor>>('/doctors', params),
  get: (id: Id) => api.get<Doctor>(`/doctors/${id}`),
  update: (id: Id, data: { name?: string; phone?: string | null; specialization?: string | null; active?: boolean }) =>
    api.patch<Doctor>(`/doctors/${id}`, data),
};

export const adminService = {
  registerAdmin: (data: { name: string; email: string; phone?: string | null }) =>
    api.post<{ id: Id; invitation: InvitationStatus }>('/admins', data),
  getThresholds: (params: Paged & { type?: VitalType; patientId?: Id } = {}) => api.get<Page<AlertThreshold>>('/admin/alert-thresholds', params),
  setThreshold: (type: VitalType, data: { field: 'systolic' | 'diastolic' | null; low: number | null; high: number | null; severity: AlertThreshold['severity']; patientId: null }) =>
    api.put<AlertThreshold>(`/admin/alert-thresholds/${type}`, data),
  updateVitalType: (type: VitalType, data: Record<string, unknown>) => api.put<VitalTypeDef>(`/admin/vital-types/${type}`, data),
};

/** Sends the set-password email again (also works as a password reset). */
export const resendInvitation = (userId: Id) => api.post<{ invitation: InvitationStatus }>(`/users/${userId}/invitations`);

// ---------- Health Monitoring API ----------

export type ReadingChanges = Partial<Record<VitalType, ReadingValue | null>>;

export const vitalsService = {
  getTypes: () => api.get<{ data: VitalTypeDef[] }>('/vital-types').then((r) => r.data),
  getToday: () => api.get<DailyLog>('/me/vitals/today'),
  /** Send only changed readings; null clears one. `date` is the day the form was opened for. */
  saveToday: (date: string, readings: ReadingChanges, idempotencyKey = crypto.randomUUID()) =>
    api.put<DailyLog & { alerts: SavedAlert[] }>('/me/vitals/today', { date, readings }, idempotencyKey),
  getLogs: (params: Range & Paged = {}) => api.get<Page<DailyLog>>('/me/vitals/logs', params),
  getTrend: (type: VitalType, period: TrendPeriod) => api.get<Trend>('/me/vitals/trends', { type, period }),
  getPatientToday: (patientId: Id) => api.get<DailyLog>(`/doctor/patients/${patientId}/vitals/today`),
  getPatientLogs: (patientId: Id, params: Range & Paged = {}) => api.get<Page<DailyLog>>(`/doctor/patients/${patientId}/vitals/logs`, params),
  getPatientTrend: (patientId: Id, type: VitalType, period: TrendPeriod) =>
    api.get<Trend>(`/doctor/patients/${patientId}/vitals/trends`, { type, period }),
  /** Same body, errors and response as saveToday; `date` is the patient's today. */
  savePatientToday: (patientId: Id, date: string, readings: ReadingChanges, idempotencyKey: string = crypto.randomUUID()) =>
    api.put<DailyLog & { alerts: SavedAlert[] }>(`/doctor/patients/${patientId}/vitals/today`, { date, readings }, idempotencyKey),
};

export const alertService = {
  list: (params: Paged & { status?: 'OPEN' | 'ACKNOWLEDGED'; patientId?: Id } = {}) => api.get<Page<VitalAlert>>('/doctor/alerts', params),
  acknowledge: (id: Id, note?: string) => api.patch<VitalAlert>(`/doctor/alerts/${id}`, { status: 'ACKNOWLEDGED', note: note || undefined }),
};

export const nutritionService = {
  getToday: () => api.get<MealDay>('/me/meals/today'),
  /** `optionCodes: []` clears the slot. Returns the whole day; 409 DAY_CHANGED after midnight. */
  saveSlot: (slot: string, date: string, optionCodes: string[]) => api.put<MealDay>(`/me/meals/today/${slot}`, { date, optionCodes }),
  getHistory: (params: Range = {}) => api.get<{ data: MealHistoryDay[] }>('/me/meals', params).then((r) => r.data),
  getPatientPlan: (patientId: Id) => api.get<DietPlan>(`/doctor/patients/${patientId}/diet-plan`),
  /** Send only what changes; `slots` replaces the whole list. 409 CONCURRENT_UPDATE if someone saved first. */
  updatePatientPlan: (patientId: Id, data: { version: number; dietLabel?: DietPlan['dietLabel']; targets?: DietPlan['targets']; slots?: MealSlot[] }) =>
    api.patch<DietPlan>(`/doctor/patients/${patientId}/diet-plan`, data),
  getPatientToday: (patientId: Id) => api.get<MealDay>(`/doctor/patients/${patientId}/meals/today`),
  getPatientHistory: (patientId: Id, params: Range = {}) => api.get<{ data: MealHistoryDay[] }>(`/doctor/patients/${patientId}/meals`, params).then((r) => r.data),
};

/** Draft food list (behind VITE_FOOD_ADMIN). Writes are admin only; 409 when a name is already taken. */
export type FoodRefBody = Omit<FoodRefItem, 'id'>;
export const foodReferenceService = {
  list: () => api.get<{ data: FoodRefItem[] }>('/food-reference').then((r) => r.data),
  create: (data: FoodRefBody) => api.post<FoodRefItem>('/admin/food-reference', data),
  update: (id: Id, data: FoodRefBody) => api.put<FoodRefItem>(`/admin/food-reference/${id}`, data),
  remove: (id: Id) => api.delete<void>(`/admin/food-reference/${id}`),
};

// ---------- Investigations, triage and care-team alerts (Auth API) ----------

export const clinicalService = {
  /** Both null removes the range. */
  setRange: (data: { test: string; field: string; low: number | null; high: number | null }) => api.put<unknown>('/admin/investigation-ranges', data),
  getTests: () => api.get<{ data: InvestigationTest[] }>('/investigation-tests').then((r) => r.data),
  getInvestigations: (patientId: Id) => api.get<{ patientId: Id; tests: InvestigationGridRow[] }>(`/patients/${patientId}/investigations`).then((r) => r.tests),
  getMyInvestigations: () => api.get<{ patientId: Id; tests: InvestigationGridRow[] }>('/patients/me/investigations').then((r) => r.tests),
  addInvestigation: (patientId: Id, data: { test: string; takenOn: string; values?: Record<string, number | string>; wnl?: boolean; comment?: string | null }) =>
    api.post<InvestigationResult>(`/patients/${patientId}/investigations`, data),
  /** Results are never deleted: a retracted one is kept with the reason and leaves the grid. */
  retractInvestigation: (patientId: Id, resultId: Id, reason: string) =>
    api.post<InvestigationResult>(`/patients/${patientId}/investigations/${resultId}/retract`, { reason }),
  getTriage: (patientId: Id) => api.get<Triage>(`/patients/${patientId}/triage`),
};

export const careAlertService = {
  /** Without patientId: only the doctor's own patients. With it: any patient. */
  list: (params: Paged & { status?: 'OPEN' | 'ACKNOWLEDGED' | 'ALL'; patientId?: Id } = {}) =>
    api.get<Page<CareAlert> & { openCount: number }>('/doctor/care-alerts', params),
  /** 409 ALERT_ALREADY_ACKNOWLEDGED if another doctor got there first. */
  acknowledge: (id: Id, note?: string) => api.patch<CareAlert>(`/doctor/care-alerts/${id}`, { note: note || undefined }),
};

// ---------- Exercise API ----------

export interface ExerciseInput {
  name?: string;
  categoryId?: Id;
  description?: string | null;
  instructions?: string[];
  /** Hindi text; null removes it */
  hi?: { name?: string | null; description?: string | null; instructions?: string[] } | null;
  /** Incentive spirometry: ask for the volume with each tick */
  recordsVolume?: boolean;
  /** Any YouTube link (Unlisted or Public, embedding allowed); null removes it. */
  videoUrl?: string | null;
  active?: boolean;
}

export interface PlanItemInput {
  exerciseId: Id;
  schedule: { daysOfWeek: number[]; timesPerDay: number };
  target?: Partial<Target> | null;
  notes?: string | null;
}

export const exerciseService = {
  getCategories: (params: { includeInactive?: boolean } = {}) => api.get<{ data: Category[] }>('/exercise-categories', params).then((r) => r.data),
  createCategory: (data: { code: string; name: string; order?: number }) => api.post<Category>('/exercise-categories', data),
  updateCategory: (id: Id, data: { name?: string; order?: number; active?: boolean }) => api.patch<Category>(`/exercise-categories/${id}`, data),
  deactivateCategory: (id: Id) => api.delete<Category>(`/exercise-categories/${id}`),

  /** Admin/doctor: the library. Patient: only the exercises in their plan. */
  /** `active`: 'true' (default) = active only, 'false' = deactivated only, 'all' = both. */
  list: (params: Paged & { category?: string; active?: 'true' | 'false' | 'all'; q?: string } = {}) => api.get<Page<Exercise>>('/exercises', params as QueryParams),
  get: (id: Id) => api.get<Exercise>(`/exercises/${id}`),
  create: (data: ExerciseInput & { name: string; categoryId: Id }) => api.post<Exercise>('/exercises', data),
  update: (id: Id, data: ExerciseInput) => api.patch<Exercise>(`/exercises/${id}`, data),
  deactivate: (id: Id) => api.delete<Exercise>(`/exercises/${id}`),
};

export const planService = {
  getMine: () => api.get<Plan>('/patients/me/exercise-plan'),
  get: (patientId: Id) => api.get<Plan>(`/patients/${patientId}/exercise-plan`),
  /** `version` is the one last seen (0 for a first plan); 409 CONCURRENT_UPDATE if someone saved since. */
  save: (patientId: Id, version: number, items: PlanItemInput[]) => api.put<Plan>(`/patients/${patientId}/exercise-plan`, { version, items }),
  versions: (patientId: Id, params: Paged = {}) => api.get<Page<Plan>>(`/patients/${patientId}/exercise-plan/versions`, params),
};

export const completionService = {
  getMyChecklist: () => api.get<Checklist>('/patients/me/exercise-checklist'),
  /** A tick, or a skip for the rest of the day: `{ status: 'SKIPPED', reason }` (no details). Undo either with `undo`. */
  complete: (
    data: { itemId: string; date: string } & ({ status?: 'DONE'; details?: { durationMin?: number; note?: string; volumeMl?: number } | null } | { status: 'SKIPPED'; reason: string }),
    idempotencyKey = crypto.randomUUID()
  ) =>
    api.post<Completion>('/exercise-completions', data, idempotencyKey),
  undo: (completionId: Id) => api.delete<null>(`/exercise-completions/${completionId}`),
  getMine: (params: Range & Paged = {}) => api.get<Page<Completion>>('/patients/me/exercise-completions', params),
  getChecklist: (patientId: Id, date?: string) => api.get<Checklist>(`/patients/${patientId}/exercise-checklist`, { date }),
  getHistory: (patientId: Id, params: Range & Paged = {}) => api.get<Page<Completion>>(`/patients/${patientId}/exercise-completions`, params),
  getCompliance: (patientId: Id, params: Range = {}) => api.get<Compliance>(`/patients/${patientId}/exercise-compliance`, params),
  /** Patients' counts over the last `days` days (1-90), each ending on that patient's today. */
  getCaseload: (days: number, scope?: PatientScope) => api.get<{ days: number; data: CaseloadRow[] }>('/doctor/exercise-compliance', { days, scope }),
};
