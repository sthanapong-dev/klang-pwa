"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ImageIcon, Minus, Package, Plus, Search, Trash2 } from "lucide-react";
import { Header, Screen } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { isApiError } from "@/lib/api/errors";
import type { Item, Movement } from "@/lib/api/types";
import { qty, recall, remember } from "@/lib/format";
import { uuid } from "@/lib/id";
import { storable, useLocations, useReasons, useStockAt, useSubmitMovement } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { ItemPicker } from "./item-picker";
import { PhotoBar, usePhotos } from "./photo-bar";

type Kind = "IN" | "OUT";
type Line = { key: string; item: Item; qty: string };

const TEXT = {
  IN: { title: "รับเข้า", location: "รับเข้าที่", submit: "บันทึกรับเข้า", done: "รับเข้าเรียบร้อย", tone: "in" },
  OUT: { title: "เบิกออก", location: "เบิกจาก", submit: "บันทึกเบิกออก", done: "เบิกออกเรียบร้อย", tone: "out" },
} as const;

/** tabs under the header: icon + label, the open one a white card with a bar in the document's colour */
const TAB_TONE = {
  IN: "data-active:text-in after:bg-in!",
  OUT: "data-active:text-out after:bg-out!",
} as const;
const TAB =
  "h-full! gap-2 rounded-none! rounded-t-(--panel-radius)! border-0! text-base! text-muted-foreground data-active:bg-card! data-active:shadow-none! after:bottom-0! after:h-[3px]! after:opacity-0 data-active:after:opacity-100 [&_svg:not([class*='size-'])]:size-5";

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

export function MovementForm({ kind }: { kind: Kind }) {
  const t = TEXT[kind];
  const locations = useLocations();
  const reasons = useReasons();
  // stock out only from places that count as available (QC / damaged areas are rejected on confirm)
  const places = storable(locations.data).filter((p) => kind === "IN" || p.counts_as_available);
  const purposes = (reasons.data ?? []).filter((r) => r.applies_to === "STOCK_OUT" && r.is_active);

  const [locationId, setLocationId] = useState<number | null>(() => Number(recall(`location.${kind}`)) || null);
  const location = places.find((p) => p.id === locationId) ?? (places.length === 1 ? places[0] : null);
  const [reasonId, setReasonId] = useState<number | null>(null);
  const [party, setParty] = useState(""); // IN: source · OUT: recipient
  const [referenceNo, setReferenceNo] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  // item search (with the camera scan button inside it)
  const [picker, setPicker] = useState(false);
  const [done, setDone] = useState<Movement | null>(null);
  const idempotencyKey = useRef<string>(null);
  const submit = useSubmitMovement();

  const itemIds = useMemo(() => [...new Set(lines.map((l) => l.item.id))], [lines]);
  const onHand = useStockAt(kind === "OUT" ? (location?.id ?? null) : null, itemIds);

  // a change after a failed attempt is a new request
  const touch = () => {
    if (submit.isError) {
      submit.reset();
      idempotencyKey.current = null;
    }
  };

  const photos = usePhotos(touch);

  const addItem = (item: Item) => {
    touch();
    setPicker(false);
    setLines((prev) => {
      const existing = prev.find((l) => l.item.id === item.id);
      if (existing) return prev.map((l) => (l === existing ? { ...l, qty: step(l.qty, 1, item.base_unit.decimal_places) } : l));
      return [...prev, { key: uuid(), item, qty: "1" }];
    });
  };
  const setQty = (key: string, value: string) => {
    touch();
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, qty: value } : l)));
  };
  const removeLine = (key: string) => {
    touch();
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const invalidQty = lines.some(
    (l) => !QTY_RE.test(l.qty.trim()) || Number(l.qty) <= 0 || tooManyDecimals(l.qty.trim(), l.item.base_unit.decimal_places)
  );
  // photos still uploading (or failed: retry or remove them) hold the save back
  const canSubmit = !!location && lines.length > 0 && !invalidQty && !photos.uploading && !photos.failed;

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
    remember(`location.${kind}`, location.id);
    idempotencyKey.current ??= uuid();
    const side = kind === "IN" ? { to_location_id: location.id } : { from_location_id: location.id };
    submit.mutate(
      {
        idempotencyKey: idempotencyKey.current,
        body: {
          movement_type: kind,
          reference_no: referenceNo.trim() || undefined,
          note: note.trim() || undefined,
          ...(kind === "IN" ? { source_text: party.trim() || undefined } : { recipient_name: party.trim() || undefined, reason_id: reasonId }),
          lines: lines.map((l) => ({ item_id: l.item.id, qty: l.qty.trim(), ...side })),
          ...(photos.assetIds.length > 0 && { attachment_asset_ids: photos.assetIds }),
          confirm: true,
        },
      },
      { onSuccess: (doc) => setDone(doc) }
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
  };

  if (done) {
    return (
      <Screen>
        <Header title={t.title} back="/" tone={t.tone} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <CheckCircle2 className={cn("size-16", kind === "IN" ? "text-in" : "text-out")} />
          <div>
            <p className="text-xl font-semibold">{t.done}</p>
            <p className="mt-1 text-muted-foreground">เลขที่เอกสาร {done.doc_no ?? done.draft_ref}</p>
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
  const purposeItems = [{ value: "", label: "ไม่ระบุ" }, ...purposes.map((r) => ({ value: String(r.id), label: r.name }))];

  return (
    <Screen>
      <Header title={t.title} back="/" tone={t.tone} />
      {/* tabs under the header: the document (where, who, items) | its attached photos.
          Both stay mounted, so photos keep uploading while the items tab is open. */}
      <Tabs defaultValue="details" className="flex-1 gap-0">
        <div className="px-3 pt-3">
          <TabsList className="h-12! w-full gap-0 rounded-none! border-b bg-transparent! p-0">
            <TabsTrigger value="details" className={cn(TAB, TAB_TONE[kind])}>
              <Package />
              สินค้า
              {lines.length > 0 && <span className="text-sm">({lines.length})</span>}
            </TabsTrigger>
            <TabsTrigger value="documents" className={cn(TAB, TAB_TONE[kind])}>
              <ImageIcon />
              เอกสาร
              {photos.photos.length > 0 && <span className="text-sm">({photos.photos.length})</span>}
              {photos.uploading && <Spinner />}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="details" keepMounted className="flex flex-col gap-3 p-3 text-sm data-hidden:hidden">
          <Card>
            <CardContent>
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel>{t.location}</FieldLabel>
                  <Select
                    items={placeItems}
                    value={location ? String(location.id) : null}
                    onValueChange={(v) => {
                      touch();
                      setLocationId(v ? Number(v) : null);
                    }}
                    disabled={locations.isPending}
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
                </Field>
                {kind === "OUT" && purposes.length > 0 && (
                  <Field>
                    <FieldLabel>วัตถุประสงค์</FieldLabel>
                    <Select items={purposeItems} value={reasonId ? String(reasonId) : ""} onValueChange={(v) => setReasonId(v ? Number(v) : null)}>
                      <SelectTrigger className="h-11! w-full text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {purposeItems.map((r) => (
                          <SelectItem key={r.value} value={r.value} className="py-2.5 text-sm">
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
                <Field>
                  <FieldLabel htmlFor="party">{kind === "IN" ? "รับจาก (ไม่บังคับ)" : "ผู้เบิก (ไม่บังคับ)"}</FieldLabel>
                  <Input
                    id="party"
                    className="h-11"
                    value={party}
                    maxLength={255}
                    onChange={(e) => setParty(e.target.value)}
                    placeholder={kind === "IN" ? "ชื่อผู้ขาย / แหล่งที่มา" : "ชื่อผู้รับของ"}
                  />
                </Field>
                <details>
                  <summary className="text-sm font-medium text-foreground">เลขที่อ้างอิง / หมายเหตุ</summary>
                  <FieldGroup className="mt-3 gap-4">
                    <Field>
                      <FieldLabel htmlFor="ref">เลขที่อ้างอิง</FieldLabel>
                      <Input id="ref" className="h-11" value={referenceNo} maxLength={100} onChange={(e) => setReferenceNo(e.target.value)} placeholder="ใบส่งของ / ใบเบิก" />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="note">หมายเหตุ</FieldLabel>
                      <Textarea id="note" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
                    </Field>
                  </FieldGroup>
                </details>
              </FieldGroup>
            </CardContent>
          </Card>

          {lines.map((line) => {
            const d = line.item.base_unit.decimal_places;
            const have = onHand.data?.[line.item.id];
            const short = kind === "OUT" && have !== undefined && Number(line.qty) > Number(have);
            const error =
              lineErrors[line.item.id] ??
              (tooManyDecimals(line.qty.trim(), d) ? (d === 0 ? "ใส่จำนวนเต็มเท่านั้น" : `ทศนิยมได้ไม่เกิน ${d} ตำแหน่ง`) : undefined);
            return (
              <Card key={line.key} size="sm">
                <CardContent className="space-y-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{line.item.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {line.item.code}
                        {kind === "OUT" && location && have !== undefined && (
                          <span className={short ? "text-destructive" : ""}>
                            {" "}
                            · คงเหลือที่นี่ {qty(have, d)} {line.item.base_unit.name}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button variant="ghost" size="icon-lg" aria-label="ลบ" onClick={() => removeLine(line.key)}>
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="icon-touch" aria-label="ลด" onClick={() => setQty(line.key, step(line.qty, -1, d))}>
                      <Minus />
                    </Button>
                    <Input
                      inputMode={d > 0 ? "decimal" : "numeric"}
                      aria-invalid={!!error || short}
                      className="h-11 text-center text-lg! font-semibold"
                      value={line.qty}
                      onChange={(e) => setQty(line.key, e.target.value.replace(/[^\d.]/g, ""))}
                      onFocus={(e) => e.target.select()}
                    />
                    <Button variant="outline" size="icon-touch" aria-label="เพิ่ม" onClick={() => setQty(line.key, step(line.qty, 1, d))}>
                      <Plus />
                    </Button>
                    <span className="w-14 truncate text-sm text-muted-foreground">{line.item.base_unit.name}</span>
                  </div>
                  {(error || short) && <p className="text-xs text-destructive">{error ?? "จำนวนมากกว่ายอดคงเหลือ"}</p>}
                </CardContent>
              </Card>
            );
          })}

          {/* search or scan (the camera button is in the search screen) */}
          <Button variant="outline" size="touch" onClick={() => setPicker(true)}>
            <Search /> ค้นหาสินค้า
          </Button>
        </TabsContent>

        <TabsContent value="documents" keepMounted className="flex flex-col gap-2 p-3 text-sm data-hidden:hidden">
          <p className="px-1 text-muted-foreground">แนบรูปใบส่งของ / สินค้า (ไม่บังคับ)</p>
          <PhotoBar photos={photos} />
        </TabsContent>

        {submit.isError && (
          <div className="px-3">
            <ErrorAlert error={submit.error} />
          </div>
        )}
        <div className="h-28" aria-hidden="true" />
      </Tabs>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-10 mx-auto max-w-lg border-t bg-card px-3 pt-3">
        <Button variant={t.tone} size="touch" className="w-full text-lg" disabled={!canSubmit || submit.isPending} onClick={onSubmit}>
          {(submit.isPending || photos.uploading) && <Spinner />}
          {photos.uploading ? "กำลังส่งรูป…" : t.submit}
          {lines.length > 0 && ` (${lines.length})`}
        </Button>
      </div>

      {picker && <ItemPicker onPick={addItem} onClose={() => setPicker(false)} />}
    </Screen>
  );
}
