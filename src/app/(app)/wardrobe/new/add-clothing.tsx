"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { AlertCircle, Camera, Check, ImagePlus, Loader2, PenLine, Sparkles, Trash2, Upload } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { processImage, toAnalysisDataUrl, type ProcessedImage } from "@/lib/image-processing"
import { api, errorMessage } from "@/lib/client/api"
import { createWardrobeItem } from "@/lib/client/wardrobe"
import { ACCEPTED_IMAGE_TYPES, CATEGORY_IDS, MAX_UPLOAD_BYTES } from "@/lib/constants"
import { cn } from "@/lib/utils"
import { Button, buttonVariants } from "@/components/ui/button"
import { PageHeader, Weaving } from "@/components/brand/primitives"
import { EMPTY_ITEM, ItemForm, type ItemValues } from "@/components/brand/item-form"
import { useI18n } from "@/lib/i18n/client"

type Analysis = {
  isClothing: boolean
  name: string
  category: (typeof CATEGORY_IDS)[number]
  subcategory: string | null
  primaryColor: string | null
  secondaryColors: string[]
  pattern: string | null
  material: string | null
  styleTags: string[]
  season: string[]
  formality: number
  occasions: string[]
  description: string | null
}

type Entry = {
  id: string
  image: ProcessedImage | null
  status: "processing" | "analyzing" | "ready" | "error" | "saving" | "saved"
  error?: string
  aiWarning?: string
  values: ItemValues
  formKey: number
}

function analysisToValues(a: Analysis): ItemValues {
  return {
    name: a.name,
    category: a.category,
    subcategory: a.subcategory,
    primary_color: a.primaryColor,
    secondary_colors: a.secondaryColors,
    pattern: a.pattern,
    material: a.material,
    season: a.season,
    style_tags: a.styleTags,
    formality: a.formality,
    occasions: a.occasions,
    description: a.description,
    notes: null,
  }
}

export function AddClothing({ welcome }: { welcome?: boolean }) {
  const router = useRouter()
  const supabase = createClient()
  const { t } = useI18n()
  const [entries, setEntries] = useState<Entry[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const analyzing = useRef(0)
  const queue = useRef<string[]>([])
  const imagesRef = useRef(new Map<string, ProcessedImage>())

  function update(id: string, patch: Partial<Entry>) {
    setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  const entriesRef = useRef(entries)
  useEffect(() => {
    entriesRef.current = entries
  }, [entries])

  async function pump() {
    while (analyzing.current < 2 && queue.current.length) {
      const id = queue.current.shift()!
      const image = imagesRef.current.get(id)
      if (!image) continue
      analyzing.current++
      update(id, { status: "analyzing" })
      ;(async () => {
        try {
          const dataUrl = await toAnalysisDataUrl(image.full)
          const { analysis } = await api<{ analysis: Analysis }>("/api/ai/analyze", { image: dataUrl })
          setEntries((list) =>
            list.map((e) =>
              e.id === id
                ? {
                    ...e,
                    status: "ready",
                    values: analysisToValues(analysis),
                    formKey: e.formKey + 1,
                    aiWarning: analysis.isClothing ? undefined : t("add.notClothing"),
                  }
                : e
            )
          )
        } catch (err) {
          update(id, {
            status: "ready",
            aiWarning: t("add.aiFailed", { msg: errorMessage(err) }),
          })
        } finally {
          analyzing.current--
          pump()
        }
      })()
    }
  }

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files).slice(0, 20)
    for (const file of list) {
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type) && !/\.(heic|heif)$/i.test(file.name)) {
        toast.error(t("add.badType", { name: file.name }))
        continue
      }
      if (file.size > MAX_UPLOAD_BYTES * 2) {
        toast.error(t("add.tooLarge", { name: file.name }))
        continue
      }
      const id = crypto.randomUUID()
      setEntries((l) => [...l, { id, image: null, status: "processing", values: EMPTY_ITEM, formKey: 0 }])
      setSelected((s) => s ?? id)
      try {
        const image = await processImage(file)
        imagesRef.current.set(id, image)
        setEntries((l) => l.map((e) => (e.id === id ? { ...e, image } : e)))
        queue.current.push(id)
        pump()
      } catch {
        update(id, { status: "error", error: t("add.unreadable") })
      }
    }
  }

  function addManual() {
    const id = crypto.randomUUID()
    setEntries((l) => [...l, { id, image: null, status: "ready", values: EMPTY_ITEM, formKey: 0 }])
    setSelected(id)
  }

  function remove(id: string) {
    const e = entries.find((x) => x.id === id)
    if (e?.image) URL.revokeObjectURL(e.image.previewUrl)
    queue.current = queue.current.filter((q) => q !== id)
    setEntries((l) => l.filter((x) => x.id !== id))
    if (selected === id) setSelected(entries.find((x) => x.id !== id && x.status !== "saved")?.id ?? null)
  }

  async function save(id: string, values: ItemValues) {
    if (!entriesRef.current.some((e) => e.id === id)) return
    update(id, { status: "saving", values })
    try {
      await createWardrobeItem(supabase, values, imagesRef.current.get(id) ?? null)
      update(id, { status: "saved" })
      toast.success(t("add.added", { name: values.name }))
      const next = entriesRef.current.find((e) => e.id !== id && (e.status === "ready" || e.status === "analyzing"))
      setSelected(next?.id ?? null)
    } catch (err) {
      update(id, { status: "ready" })
      toast.error(errorMessage(err) || t("add.uploadFailed"))
    }
  }

  async function saveAll() {
    const ready = entriesRef.current.filter((e) => e.status === "ready" && e.values.name.trim())
    for (const e of ready) await save(e.id, e.values)
  }

  useEffect(() => () => entriesRef.current.forEach((e) => e.image && URL.revokeObjectURL(e.image.previewUrl)), [])

  const current = entries.find((e) => e.id === selected)
  const pending = entries.filter((e) => e.status !== "saved")
  const savedCount = entries.filter((e) => e.status === "saved").length
  const readyCount = entries.filter((e) => e.status === "ready" && e.values.name.trim()).length
  const busy = entries.some((e) => e.status === "processing" || e.status === "analyzing")

  return (
    <>
      <PageHeader
        eyebrow={welcome ? t("add.eyebrowWelcome") : t("wardrobe.eyebrow")}
        title={welcome ? t("add.titleWelcome") : t("add.title")}
        description={t("add.description")}
        actions={
          savedCount > 0 && (
            <Link href="/wardrobe" className={buttonVariants({ variant: "outline" })}>
              {t("add.viewAdded", { n: savedCount })}
            </Link>
          )
        }
      />

      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        className="sr-only"
        aria-label={t("add.upload")}
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files)
          e.target.value = ""
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-label={t("add.takePhoto")}
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files)
          e.target.value = ""
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          addFiles(e.dataTransfer.files)
        }}
        className={cn(
          "rounded-2xl border border-dashed bg-card transition-colors",
          dragOver ? "border-primary bg-accent" : "border-border",
          pending.length ? "p-4" : "px-6 py-14"
        )}
      >
        {!pending.length && (
          <div className="mb-8 text-center">
            <ImagePlus className="mx-auto size-10 text-muted-foreground" strokeWidth={1} />
            <p className="mt-4 font-display text-3xl">{t("add.drop")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t("add.formats")}</p>
          </div>
        )}
        <div className={cn("flex flex-wrap gap-2", !pending.length && "justify-center")}>
          <Button onClick={() => fileInput.current?.click()}>
            <Upload /> {t("add.upload")}
          </Button>
          <Button variant="outline" onClick={() => cameraInput.current?.click()}>
            <Camera /> {t("add.takePhoto")}
          </Button>
          <Button variant="ghost" onClick={addManual}>
            <PenLine /> {t("add.manual")}
          </Button>
          {readyCount > 1 && (
            <Button variant="outline" className="ml-auto" onClick={saveAll}>
              <Check /> {t("add.saveAll", { n: readyCount })}
            </Button>
          )}
        </div>
      </div>

      {pending.length > 0 && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[220px_1fr]">
          <ol className="scrollbar-none flex gap-3 overflow-x-auto lg:flex-col lg:overflow-visible" aria-label={t("add.toReview")}>
            {pending.map((e, i) => (
              <li key={e.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setSelected(e.id)}
                  aria-current={selected === e.id}
                  className={cn(
                    "flex w-44 items-center gap-3 rounded-xl border bg-card p-2 text-left transition-colors lg:w-full",
                    selected === e.id ? "border-primary" : "border-border hover:border-foreground/20"
                  )}
                >
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-canvas">
                    {e.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={e.image.previewUrl} alt="" className="h-full w-full object-cover mix-blend-multiply" />
                    )}
                    {!e.image && e.status !== "processing" && <PenLine className="absolute inset-0 m-auto size-5 text-muted-foreground" />}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm">{e.values.name || t("add.piece", { n: i + 1 })}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      {(e.status === "processing" || e.status === "analyzing" || e.status === "saving") && (
                        <Loader2 className="size-3 animate-spin" />
                      )}
                      {e.status === "error" && <AlertCircle className="size-3 text-destructive" />}
                      {
                        {
                          processing: e.image ? t("add.stWaiting") : t("add.stPreparing"),
                          analyzing: t("add.stRecognising"),
                          ready: t("add.stReady"),
                          error: t("add.stError"),
                          saving: t("add.stUploading"),
                          saved: t("add.stSaved"),
                        }[e.status]
                      }
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ol>

          {current && current.status !== "saved" && (
            <section className="grid animate-rise gap-8 rounded-2xl border border-border bg-card p-5 sm:p-8 md:grid-cols-[minmax(0,280px)_1fr]" aria-label={t("add.reviewAria")}>
              <div>
                <div className="sticky top-20 aspect-[4/5] overflow-hidden rounded-xl bg-canvas">
                  {current.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={current.image.previewUrl} alt={t("add.uploadedAlt")} className="h-full w-full object-contain p-4 mix-blend-multiply" />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                      <PenLine className="size-6" strokeWidth={1.2} />
                      {t("add.noPhoto")}
                    </div>
                  )}
                </div>
              </div>
              <div className="min-w-0">
                {current.status === "processing" || current.status === "analyzing" ? (
                  <div className="flex h-full min-h-72 items-center justify-center">
                    <Weaving label={current.status === "processing" ? t("add.preparingPhoto") : t("add.recognisingPiece")} />
                  </div>
                ) : current.status === "error" ? (
                  <div className="flex h-full flex-col items-start justify-center gap-4">
                    <p className="text-sm text-destructive">{current.error}</p>
                    <Button variant="outline" onClick={() => remove(current.id)}>
                      <Trash2 /> {t("common.remove")}
                    </Button>
                  </div>
                ) : (
                  <>
                    {current.aiWarning ? (
                      <p className="mb-6 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-xs text-muted-foreground">
                        <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {current.aiWarning}
                      </p>
                    ) : current.image ? (
                      <p className="mb-6 flex items-center gap-2 text-xs text-muted-foreground">
                        <Sparkles className="size-3.5" /> {t("add.suggested")}
                      </p>
                    ) : null}
                    <ItemForm
                      key={`${current.id}-${current.formKey}`}
                      defaultValues={current.values}
                      onChange={(v) =>
                        setEntries((l) => l.map((e) => (e.id === current.id ? { ...e, values: v } : e)))
                      }
                      onSubmit={(v) => save(current.id, v)}
                      submitting={current.status === "saving"}
                      submitLabel={t("add.saveToWardrobe")}
                      secondaryAction={
                        <Button type="button" variant="ghost" onClick={() => remove(current.id)}>
                          {t("add.discard")}
                        </Button>
                      }
                    />
                  </>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {savedCount > 0 && !pending.length && (
        <div className="mt-10 flex flex-col items-center rounded-2xl bg-card p-10 text-center">
          <Check className="size-8" strokeWidth={1.4} />
          <p className="mt-4 font-display text-3xl">{t("add.piecesAdded", { n: savedCount })}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("add.addMore")}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button onClick={() => router.push("/studio")}>
              <Sparkles /> {t("add.createOutfit")}
            </Button>
            <Button variant="outline" onClick={() => router.push("/wardrobe")}>
              {t("add.viewWardrobe")}
            </Button>
          </div>
        </div>
      )}

      {busy && <p className="sr-only" aria-live="polite">{t("add.processing")}</p>}
    </>
  )
}
