// Backend error envelope: { status: false, message?, meta?, error: { code, ...extra }, errors?: [{ field, error }] }
// Branch on `code`, never on `message`.
export type FieldError = { field: string; error: string };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly fieldErrors: FieldError[];
  readonly meta: Record<string, unknown> | undefined;
  readonly detail: Record<string, unknown> | undefined;

  constructor(status: number, body: unknown) {
    const b = (body ?? {}) as {
      message?: string;
      error?: { code?: string } & Record<string, unknown>;
      errors?: FieldError[];
      meta?: Record<string, unknown>;
    };
    super(b.message || `Request failed (${status})`);
    this.name = "ApiError";
    this.status = status;
    this.code = typeof b.error?.code === "string" ? b.error.code : undefined;
    this.fieldErrors = Array.isArray(b.errors) ? b.errors : [];
    this.meta = b.meta;
    this.detail = b.error;
  }
}

export const isApiError = (err: unknown): err is ApiError => err instanceof ApiError;

const CODES: Record<string, string> = {
  INVALID_CREDENTIALS: "ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง",
  ACCOUNT_DEACTIVATED: "บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ",
  RATE_LIMITED: "ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่",
  PASSWORD_CHANGE_REQUIRED: "กรุณาเปลี่ยนรหัสผ่านที่เว็บหลักก่อนใช้งาน",
  INSUFFICIENT_PERMISSION: "คุณไม่มีสิทธิ์ทำรายการนี้",
  SESSION_REVOKED: "อุปกรณ์นี้ถูกออกจากระบบแล้ว กรุณาเข้าสู่ระบบใหม่",
  SESSION_EXPIRED: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่",
  REFRESH_TOKEN_REUSED: "ตรวจพบการใช้งานผิดปกติ ระบบออกจากระบบให้เพื่อความปลอดภัย",
  IDEMPOTENCY_IN_PROGRESS: "รายการนี้กำลังดำเนินการอยู่",
  IDEMPOTENCY_KEY_MISMATCH: "คำขอนี้ถูกส่งไปแล้วด้วยข้อมูลอื่น กรุณาลองอีกครั้ง",
  RECORD_NOT_FOUND: "ไม่พบข้อมูลนี้ อาจถูกลบไปแล้ว",
  INVALID_REFERENCE: "ข้อมูลที่เลือกไม่มีอยู่แล้ว กรุณาโหลดใหม่",
  INSUFFICIENT_STOCK: "ยอดคงเหลือไม่พอ รายการยังไม่ถูกบันทึก",
  MOVEMENT_INVALID: "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบ",
  BACKDATE_NOT_ALLOWED: "คุณไม่มีสิทธิ์ลงวันที่ย้อนหลัง",
  NO_ORGANIZATION: "กรุณาเลือกเวิร์คสเปซก่อน",
  TENANT_UNAVAILABLE: "เวิร์คสเปซนี้ใช้งานไม่ได้ในขณะนี้",
  USER_NOT_REGISTERED: "บัญชีนี้ไม่ได้อยู่ในเวิร์คสเปซนี้",
  QUOTA_EXCEEDED: "เกินจำนวนที่แพ็กเกจกำหนด",
  FEATURE_NOT_IN_PLAN: "แพ็กเกจปัจจุบันไม่มีฟีเจอร์นี้",
  SUBSCRIPTION_EXPIRED: "แพ็กเกจหมดอายุแล้ว ดูข้อมูลได้แต่บันทึกไม่ได้",
  LICENSE_UNAVAILABLE: "ตรวจสอบแพ็กเกจไม่ได้ชั่วคราว กรุณาลองใหม่",
};

/** message for the user (Thai); falls back to the server message */
export function errorMessage(err: unknown): string {
  if (isApiError(err)) {
    if (err.code === "TOO_MANY_LOGIN_ATTEMPTS") {
      const seconds = Number(err.meta?.retry_after_seconds);
      return Number.isFinite(seconds)
        ? `เข้าสู่ระบบผิดหลายครั้ง กรุณาลองใหม่ในอีก ${Math.max(1, Math.ceil(seconds / 60))} นาที`
        : "เข้าสู่ระบบผิดหลายครั้ง กรุณาลองใหม่ภายหลัง";
    }
    if (err.code && CODES[err.code]) return CODES[err.code];
    if (err.status >= 500) return "ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง";
    if (err.fieldErrors.length) return err.fieldErrors.map((e) => e.error).join(", ");
    return err.message;
  }
  if (err instanceof TypeError) return "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต";
  return "เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ";
}
