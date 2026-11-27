"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, ChevronDown, Minus, Plus, ScanLine, Search, Trash2 } from "lucide-react";
import { Header, Screen } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { useCanScan } from "@/components/scanner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { isApiError } from "@/lib/api/errors";
import type { CreateMovementBody, Item, Movement } from "@/lib/api/types";
import { formatVariantOptions, qty, workspaceRecall, workspaceRemember } from "@/lib/format";
import { useDockGuard } from "@/lib/dock-guard";
import { uuid } from "@/lib/id";
import { storable, useLocations, useReasons, useStockAt, useSubmitMovement } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";
import { ItemPicker } from "./item-picker";
import { PhotoBar, usePhotos } from "./photo-bar";

type Kind = "IN" | "OUT";
type Line = { key: string; item: Item; qty: string };
type ItemWithOptions = Item & { options?: Record<string, string> | null };

const TEXT = {
  IN: { title: "รับเข้า", location: "รับเข้าที่ *", submit: "บันทึกรับเข้า", done: "รับเข้าเรียบร้อย", tone: "in" },
  OUT: { title: "เบิกออก", location: "เบิกจาก *", submit: "บันทึกเบิกออก", done: "เบิกออกเรียบร้อย", tone: "out" },
} as const;

const QTY_RE = /^\d{1,15}(\.\d{1,3})?$/;

/** MOVEMENT_INVALID error.lines[].reason (fn_confirm_movement) */
const LINE_REASONS: Record<string, string> = {
  ITEM_INACTIVE: "สินค้านี้ถูกปิดใช้งานแล้ว",
  FROM_LOCATION_INACTIVE: "ที่เก็บนี้ถูกปิดใช้งาน",
  TO_LOCATION_INACTIVE: "ที่เก็บนี้ถูกปิดใช้งาน",
  FROM_LOCATION_NOT_STORABLE: "ที่เก็บนี้เก็บสินค้าไม่ได้",
  TO_LOCATION_NOT_STORABLE: "ที่เก็บนี้เก็บสินค้าไม่ได้",
  FROM_LOCATION_NOT_AVAILABLE: "เบิกจากที่เก็บนี้ไม่ได้ (ไม่นับเป็นพร้อมใช้)",
};

/** decimals typed beyond what the unit allows */
const tooManyDecimals = (value: string, decimals: number) => (value.split(".")[1]?.length ?? 0) > decimals;

function step(value: string, delta: number, decimals: number) {
  const n = Math.max(0, (Number(value) || 0) + delta);
  return String(Number(n.toFixed(decimals)));
}

function isUnknownOutcomeError(err: unknown): boolean {
  if (!err) return false;
  if (!isApiError(err)) return true; // network / timeout / aborted
  return err.status >= 500 || err.code === "IDEMPOTENCY_IN_PROGRESS";
}

export function MovementForm({ kind }: { kind: Kind }) {
  const t = TEXT[kind];
  const router = useRouter();
  const canScan = useCanScan();
  const organization = useAuthStore((s) => s.organization);
  const orgKey = organization?.id ?? organization?.ref ?? null;
  const workspaceName = organization?.name;
  const locations = useLocations();
  const reasons = useReasons();
  // stock out only from places that count as available (QC / damaged areas are rejected on confirm)
  const places = storable(locations.data).filter((p) => kind === "IN" || p.counts_as_available);
  const purposes = (reasons.data ?? []).filter((r) => r.applies_to === "STOCK_OUT" && r.is_active);

  const [locationId, setLocationId] = useState<number | null>(() => Number(workspaceRecall(orgKey, `location.${kind}`)) || null);
  const location = places.find((p) => p.id === locationId) ?? (places.length === 1 ? places[0] : null);
  const [reasonId, setReasonId] = useState<number | null>(null);
  const selectedReason = purposes.find((r) => r.id === reasonId) ?? (purposes.length === 1 ? purposes[0] : null);
  const [party, setParty] = useState(""); // IN: source · OUT: recipient
  const [referenceNo, setReferenceNo] = useState("");
  const [note, setNote] = useState("");
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [picker, setPicker] = useState<{ open: boolean; scan: boolean }>({ open: false, scan: false });
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string>("/");
  const [done, setDone] = useState<Movement | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const pendingPayload = useRef<{ body: CreateMovementBody; key: string } | null>(null);
  const submit = useSubmitMovement();

  const unknownOutcome = submit.isError && isUnknownOutcomeError(submit.error);

  const itemIds = useMemo(() => [...new Set(lines.map((l) => l.item.id))], [lines]);
  const onHand = useStockAt(kind === "OUT" ? (location?.id ?? null) : null, itemIds);

  const hasUnsaved = !done && (lines.length > 0 || Boolean(party.trim()) || Boolean(referenceNo.trim()) || Boolean(note.trim()));
  useEffect(() => {
    if (!hasUnsaved) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsaved]);

  // a known validation/business failure resets idempotency on edit; unknown outcome locks edits until retried or explicitly cleared
  const touch = () => {
    if (unknownOutcome) return;
    if (submit.isError) {
      submit.reset();
      idempotencyKey.current = null;
      pendingPayload.current = null;
    }
  };

  const photos = usePhotos(touch);

  const addItem = (item: Item) => {
    if (unknownOutcome) return;
    touch();
    setPicker({ open: false, scan: false });
    setLines((prev) => {
      const existing = prev.find((l) => l.item.id === item.id);
      if (existing) return prev.map((l) => (l === existing ? { ...l, qty: step(l.qty, 1, item.base_unit.decimal_places) } : l));
      return [...prev, { key: uuid(), item, qty: "1" }];
    });
  };
  const setQty = (key: string, value: string) => {
    if (unknownOutcome) return;
    touch();
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, qty: value } : l)));
  };
  const removeLine = (key: string) => {
    if (unknownOutcome) return;
    touch();
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const invalidQty = lines.some(
    (l) => !QTY_RE.test(l.qty.trim()) || Number(l.qty) <= 0 || tooManyDecimals(l.qty.trim(), l.item.base_unit.decimal_places),
  );
  const missingOutReason = kind === "OUT" && (reasons.isError || purposes.length === 0 || !selectedReason);

  const blockerReason = !location
    ? "กรุณาเลือกที่เก็บสินค้า"
    : kind === "OUT" && reasons.isError
      ? "โหลดรายการวัตถุประสงค์ไม่สำเร็จ"
      : kind === "OUT" && !reasons.isPending && purposes.length === 0
        ? "ยังไม่มีวัตถุประสงค์การเบิกออกที่ใช้งานได้"
        : kind === "OUT" && !selectedReason
          ? "กรุณาเลือกวัตถุประสงค์การเบิกออก"
          : lines.length === 0
            ? "กรุณาเพิ่มสินค้าอย่างน้อย 1 รายการ"
            : invalidQty
              ? "กรุณาตรวจสอบจำนวนสินค้าให้ถูกต้อง"
              : photos.uploading
                ? "กำลังอัปโหลดรูปภาพ…"
                : photos.failed
                  ? "มีรูปที่อัปโหลดไม่สำเร็จ กรุณาลองใหม่หรือลบรูปนั้น"
                  : null;

  const canSubmit = !blockerReason && !unknownOutcome && !missingOutReason;

  // errors by line: INSUFFICIENT_STOCK shortages / MOVEMENT_INVALID lines
  const lineErrors = useMemo(() => {
    const out: Record<number, string> = {};
    const err = submit.error;
    if (!isApiError(err)) return out;
    const shortages = (err.detail?.shortages ?? []) as { item_id: number; available: string; required: string }[];
    for (const s of shortages) out[s.item_id] = `คงเหลือ ${qty(s.available)} ต้องการ ${qty(s.required)}`;
    const invalid = (err.detail?.lines ?? []) as { line_no: number; reason: string; decimal_places?: number }[];
    for (const l of invalid) {
      const line = lines[l.line_no - 1];
      if (!line) continue;
      out[line.item.id] =
        l.reason === "TOO_MANY_DECIMALS" ? `ทศนิยมได้ไม่เกิน ${l.decimal_places ?? 0} ตำแหน่ง` : (LINE_REASONS[l.reason] ?? `รายการนี้ไม่ถูกต้อง (${l.reason})`);
    }
    return out;
  }, [submit.error, lines]);

  const onSubmit = () => {
    if (!canSubmit || !location) return;
    workspaceRemember(orgKey, `location.${kind}`, location.id);
    idempotencyKey.current ??= uuid();
    const side = kind === "IN" ? { to_location_id: location.id } : { from_location_id: location.id };
    const body: CreateMovementBody = {
      movement_type: kind,
      reference_no: referenceNo.trim() || undefined,
      note: note.trim() || undefined,
      ...(kind === "IN" ? { source_text: party.trim() || undefined } : { recipient_name: party.trim() || undefined, reason_id: selectedReason?.id ?? null }),
      lines: lines.map((l) => ({ item_id: l.item.id, qty: l.qty.trim(), ...side })),
      ...(photos.assetIds.length > 0 && { attachment_asset_ids: photos.assetIds }),
      confirm: true,
    };
    const key = idempotencyKey.current;
    pendingPayload.current = { body, key };
    submit.mutate({ idempotencyKey: key, body }, { onSuccess: (doc) => setDone(doc) });
  };

  const retrySameRequest = () => {
    if (!pendingPayload.current) return;
    submit.mutate(
      { idempotencyKey: pendingPayload.current.key, body: pendingPayload.current.body },
      { onSuccess: (doc) => setDone(doc) },
    );
  };

  const reset = () => {
    setLines([]);
    setParty("");
    setReferenceNo("");
    setNote("");
    setReasonId(null);
    setDone(null);
    photos.clear();
    submit.reset();
    idempotencyKey.current = null;
    pendingPayload.current = null;
  };

  const setCanLeave = useDockGuard((s) => s.setCanLeave);
  useEffect(() => {
    setCanLeave((nextHref: string) => {
      if (hasUnsaved || unknownOutcome) {
        setPendingHref(nextHref);
        setLeaveConfirmOpen(true);
        return false;
      }
      return true;
    });
    return () => setCanLeave(null);
  }, [hasUnsaved, unknownOutcome, setCanLeave]);

  const handleBackClick = () => {
    if (hasUnsaved || unknownOutcome) {
      setPendingHref("/");
      setLeaveConfirmOpen(true);
      return;
    }
    router.push("/");
  };

  if (done) {
    return (
      <Screen>
        <Header title={t.title} subtitle={workspaceName} back="/" tone={t.tone} />
        <div
          className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center"
          style={{ paddingBottom: "calc(var(--dock-height, 72px) + 1.5rem)" }}
        >
          <CheckCircle2 className={cn("size-16", kind === "IN" ? "text-in" : "text-out")} />
          <div>
            <p className="text-xl font-semibold">{t.done}</p>
            <p className="mt-1 text-base font-medium text-muted-foreground">เลขที่เอกสาร {done.doc_no ?? done.draft_ref}</p>
            <p className="text-sm text-muted-foreground">
              {done.lines.length} รายการ · {location?.name}
              {done.attachments.length > 0 && ` · แนบ ${done.attachments.length} รูป`}
            </p>
          </div>
          <div className="mt-4 flex w-full flex-col gap-2">
            <Button variant={t.tone} size="touch" onClick={reset}>
              ทำรายการ{t.title}ต่อ
            </Button>
            <Link href="/" className={buttonVariants({ variant: "outline", size: "touch" })}>
              กลับหน้าแรก
            </Link>
          </div>
        </div>
      </Screen>
    );
  }

  const placeItems = places.map((p) => ({ value: String(p.id), label: `${p.code} · ${p.name}` }));
  const purposeItems = purposes.map((r) => ({ value: String(r.id), label: r.name }));

  return (
    <Screen>
      <Header title={t.title} subtitle={workspaceName} back={handleBackClick} tone={t.tone} />

      <div className="flex flex-1 flex-col gap-4 p-4 text-sm">
        {/* 1. Required fields: location & reason */}
        <Card>
          <CardContent className="p-4">
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel>{t.location}</FieldLabel>
                {locations.isError ? (
                  <div className="space-y-2">
                    <ErrorAlert error={locations.error} />
                    <Button variant="outline" size="sm" className="h-11" onClick={() => void locations.refetch()}>
                      โหลดที่เก็บใหม่
                    </Button>
                  </div>
                ) : !locations.isPending && places.length === 0 ? (
                  <ErrorAlert>ไม่พบคลัง/ที่เก็บที่ใช้งานได้สำหรับการ{t.title}</ErrorAlert>
                ) : (
                  <Select
                    items={placeItems}
                    value={location ? String(location.id) : null}
                    onValueChange={(v) => {
                      touch();
                      setLocationId(v ? Number(v) : null);
                    }}
                    disabled={locations.isPending || unknownOutcome}
                  >
                    <SelectTrigger className="h-11! w-full text-sm">
                      <SelectValue placeholder={locations.isPending ? "กำลังโหลด…" : "เลือกที่เก็บ"} />
                    </SelectTrigger>
                    <SelectContent>
                      {placeItems.map((p) => (
                        <SelectItem key={p.value} value={p.value} className="py-2.5 text-sm">
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>

              {kind === "OUT" && (
                <Field>
                  <FieldLabel>วัตถุประสงค์ *</FieldLabel>
                  {reasons.isError ? (
                    <div className="space-y-2">
                      <ErrorAlert error={reasons.error} />
                      <Button variant="outline" size="sm" className="h-11" onClick={() => void reasons.refetch()}>
                        โหลดวัตถุประสงค์ใหม่
                      </Button>
                    </div>
                  ) : !reasons.isPending && purposes.length === 0 ? (
                    <ErrorAlert>ยังไม่มีวัตถุประสงค์การเบิกออกที่ใช้งานอยู่ กรุณาตั้งค่าในระบบหลักก่อนทำรายการ</ErrorAlert>
                  ) : (
                    <Select
                      items={purposeItems}
                      value={selectedReason ? String(selectedReason.id) : null}
                      onValueChange={(v) => {
                        touch();
                        setReasonId(v ? Number(v) : null);
                      }}
                      disabled={reasons.isPending || unknownOutcome}
                    >
                      <SelectTrigger className="h-11! w-full text-sm">
                        <SelectValue placeholder={reasons.isPending ? "กำลังโหลด…" : "เลือกวัตถุประสงค์"} />
                      </SelectTrigger>
                      <SelectContent>
                        {purposeItems.map((r) => (
                          <SelectItem key={r.value} value={r.value} className="py-2.5 text-sm">
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            </FieldGroup>
          </CardContent>
        </Card>

        {/* 2. Paired Scan / Search buttons */}
        <div className="grid grid-cols-2 gap-2">
          {canScan && (
            <Button
              type="button"
              variant={t.tone}
              size="touch"
              disabled={unknownOutcome}
              onClick={() => setPicker({ open: true, scan: true })}
            >
              <ScanLine />
              สแกนเพิ่มสินค้า
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="touch"
            className={cn(!canScan && "col-span-2")}
            disabled={unknownOutcome}
            onClick={() => setPicker({ open: true, scan: false })}
          >
            <Search />
            ค้นหาสินค้า
          </Button>
        </div>

        {/* 3. Item lines */}
        {lines.length > 0 && (
          <div className="space-y-3">
            {lines.map((line) => {
              const item = line.item as ItemWithOptions;
              const d = item.base_unit.decimal_places;
              const variantText = formatVariantOptions(item.options);
              const checkingOnHand = kind === "OUT" && Boolean(location) && (onHand.isPending || onHand.isFetching);
              const have = checkingOnHand ? undefined : onHand.data?.[item.id];
              const short = kind === "OUT" && have !== undefined && Number(line.qty) > Number(have);
              const qtyErr =
                lineErrors[item.id] ??
                (line.qty.trim() !== "" && Number(line.qty) <= 0
                  ? "จำนวนต้องมากกว่า 0"
                  : tooManyDecimals(line.qty.trim(), d)
                    ? d === 0
                      ? "ใส่จำนวนเต็มเท่านั้น"
                      : `ทศนิยมได้ไม่เกิน ${d} ตำแหน่ง`
                    : undefined);

              return (
                <Card key={line.key} size="sm">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-base font-medium leading-snug">{item.name}</div>
                        {variantText && <div className="mt-0.5 text-xs font-medium text-brand">{variantText}</div>}
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {item.code}
                          {kind === "OUT" && location && checkingOnHand && (
                            <span className="text-muted-foreground"> · กำลังเช็กยอด...</span>
                          )}
                          {kind === "OUT" && location && !checkingOnHand && have !== undefined && (
                            <span className={cn(short && "font-medium text-destructive")}>
                              {" "}
                              · คงเหลือที่นี่ {qty(have, d)} {item.base_unit.name}
                            </span>
                          )}
                          {kind === "OUT" && location && !checkingOnHand && onHand.isError && (
                            <span className="text-destructive"> · โหลดยอดคงเหลือไม่สำเร็จ</span>
                          )}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-touch"
                        aria-label={`ลบ ${item.name}`}
                        disabled={unknownOutcome}
                        onClick={() => removeLine(line.key)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-touch"
                        aria-label="ลดจำนวน"
                        disabled={unknownOutcome}
                        onClick={() => setQty(line.key, step(line.qty, -1, d))}
                      >
                        <Minus />
                      </Button>
                      <Input
                        inputMode={d > 0 ? "decimal" : "numeric"}
                        aria-label={`จำนวน ${item.name}`}
                        aria-invalid={!!qtyErr || short}
                        disabled={unknownOutcome}
                        className="h-11 text-center text-lg! font-semibold tabular-nums"
                        value={line.qty}
                        onChange={(e) => setQty(line.key, e.target.value.replace(/[^\d.]/g, ""))}
                        onFocus={(e) => e.target.select()}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-touch"
                        aria-label="เพิ่มจำนวน"
                        disabled={unknownOutcome}
                        onClick={() => setQty(line.key, step(line.qty, 1, d))}
                      >
                        <Plus />
                      </Button>
                      <span className="w-16 truncate text-sm font-medium text-foreground">{item.base_unit.name}</span>
                    </div>
                    {(qtyErr || short) && <p className="text-xs font-medium text-destructive">{qtyErr ?? "จำนวนมากกว่ายอดคงเหลือ"}</p>}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* 4. Collapsible optional details & photos (always keeps photo upload/failure status visible) */}
        <Card size="sm">
          <CardContent className="p-4">
            <button
              type="button"
              aria-expanded={optionalOpen}
              onClick={() => setOptionalOpen((o) => !o)}
              className="flex min-h-11 w-full items-center justify-between gap-2 text-left font-medium"
            >
              <span className="flex flex-wrap items-center gap-2">
                <span>รายละเอียดเพิ่มเติม & รูปภาพ (ไม่บังคับ)</span>
                {photos.photos.length > 0 && (
                  <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">{photos.photos.length} รูป</span>
                )}
                {photos.uploading && (
                  <span className="inline-flex items-center gap-1 rounded bg-brand/10 px-2 py-0.5 text-xs text-brand">
                    <Spinner /> กำลังอัปโหลด
                  </span>
                )}
                {photos.failed && (
                  <span className="inline-flex items-center gap-1 rounded bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
                    อัปโหลดรูปไม่สำเร็จ
                  </span>
                )}
              </span>
              <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", optionalOpen && "rotate-180")} />
            </button>

            {!optionalOpen && photos.failed && (
              <p className="mt-2 text-xs font-medium text-destructive">มีรูปภาพที่อัปโหลดไม่สำเร็จ กดเปิดส่วนนี้เพื่อลองใหม่หรือลบรูป</p>
            )}

            {optionalOpen && (
              <div className="mt-3 space-y-4 border-t pt-3">
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel htmlFor="party">{kind === "IN" ? "รับจาก (ไม่บังคับ)" : "ผู้เบิก (ไม่บังคับ)"}</FieldLabel>
                    <Input
                      id="party"
                      className="h-11"
                      value={party}
                      maxLength={255}
                      disabled={unknownOutcome}
                      onChange={(e) => setParty(e.target.value)}
                      placeholder={kind === "IN" ? "ชื่อผู้ขาย / แหล่งที่มา" : "ชื่อผู้รับของ"}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="ref">เลขที่อ้างอิง</FieldLabel>
                    <Input
                      id="ref"
                      className="h-11"
                      value={referenceNo}
                      maxLength={100}
                      disabled={unknownOutcome}
                      onChange={(e) => setReferenceNo(e.target.value)}
                      placeholder="ใบส่งของ / ใบเบิก"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="note">หมายเหตุ</FieldLabel>
                    <Textarea id="note" value={note} maxLength={2000} disabled={unknownOutcome} onChange={(e) => setNote(e.target.value)} />
                  </Field>
                </FieldGroup>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">แนบรูปใบส่งของ / สินค้า (ไม่บังคับ)</p>
                  <PhotoBar photos={photos} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 5. Submit errors / unknown outcome */}
        {unknownOutcome ? (
          <div className="space-y-3 rounded-(--panel-radius) border border-destructive/40 bg-destructive/10 p-4">
            <div className="flex items-start gap-2.5 text-destructive">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">ยังยืนยันผลไม่ได้</p>
                <p className="text-xs text-foreground">
                  การเชื่อมต่อขาดหายหรือระบบตอบกลับไม่สมบูรณ์ คำขอเดิมอาจถูกบันทึกแล้ว เพื่อป้องกันการบันทึกซ้ำ กรุณากดลองส่งคำขอเดิมซ้ำจนทราบผล
                  (หากออกจากหน้านี้จะไม่สามารถทำคำขอเดิมซ้ำจากฟอร์มนี้ได้)
                </p>
              </div>
            </div>
            <Button variant={t.tone} size="touch" className="w-full" disabled={submit.isPending} onClick={retrySameRequest}>
              {submit.isPending && <Spinner />}
              ลองส่งคำขอเดิมซ้ำ
            </Button>
          </div>
        ) : submit.isError ? (
          <ErrorAlert error={submit.error} />
        ) : null}

        <div aria-hidden="true" style={{ height: "calc(var(--dock-height, 88px) + 6.5rem)" }} />
      </div>

      <div
        style={{ bottom: "calc(var(--dock-height, 0px) + 8px)" }}
        className="fixed inset-x-0 z-20 mx-auto max-w-lg rounded-t-(--panel-radius) border border-b-0 bg-card/95 px-4 py-2.5 shadow-sm backdrop-blur"
      >
        {blockerReason && (lines.length > 0 || kind === "OUT") && (
          <p className="mb-1.5 truncate text-center text-xs text-muted-foreground">{blockerReason}</p>
        )}
        <Button
          type="button"
          variant={t.tone}
          size="touch"
          className="w-full text-base font-semibold"
          disabled={!canSubmit || submit.isPending}
          onClick={onSubmit}
        >
          {(submit.isPending || photos.uploading) && <Spinner />}
          {photos.uploading ? "กำลังส่งรูป…" : `${t.submit}${lines.length > 0 ? ` (${lines.length} รายการ)` : ""}`}
        </Button>
      </div>

      {picker.open && (
        <ItemPicker
          startScanning={picker.scan}
          onPick={addItem}
          onClose={() => setPicker({ open: false, scan: false })}
        />
      )}

      {leaveConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              setLeaveConfirmOpen(false);
            }
          }}
        >
          <div className="w-full max-w-sm space-y-4 rounded-(--panel-radius) border border-border bg-card p-5 shadow-lg">
            <div className="space-y-1.5">
              <h2 id="leave-confirm-title" className="text-base font-semibold">
                {unknownOutcome ? "ยังยืนยันผลคำขอเดิมไม่ได้" : "มีรายการที่ยังไม่ได้บันทึก"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {unknownOutcome
                  ? "หากออกจากหน้านี้จะไม่สามารถลองส่งคำขอเดิมซ้ำจากฟอร์มนี้ได้ และคำขอเดิมอาจถูกบันทึกไปแล้ว ต้องการออกหรือไม่?"
                  : "ข้อมูลและรายการสินค้าที่กรอกไว้จะหายไป ต้องการออกจากหน้านี้หรือไม่?"}
              </p>
            </div>
            <div className="flex flex-col gap-2 min-[360px]:flex-row">
              <Button
                type="button"
                variant={t.tone}
                size="touch"
                className="flex-1"
                autoFocus
                onClick={() => setLeaveConfirmOpen(false)}
              >
                อยู่หน้านี้ต่อ
              </Button>
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="flex-1"
                onClick={() => {
                  setLeaveConfirmOpen(false);
                  router.push(pendingHref);
                }}
              >
                ออกจากหน้านี้
              </Button>
            </div>
          </div>
        </div>
      )}
    </Screen>
  );
}
