"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BellRing, Loader2, Lock, Mail, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTheme } from "next-themes";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { LearningModeSwitch } from "@/components/course/learning-mode";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { usePush, type PushState } from "@/hooks/notifications";
import { keys, useApplyUser, useLeagueOptIn, useSession } from "@/hooks/queries";
import { api, ApiError, type User } from "@/lib/api";
import { playSound, setSoundEffectsEnabled, useSoundEffects } from "@/lib/sound";
import { cn } from "@/lib/utils";

/**
 * One idea per step, each beside the page it talks about. The pictures are the
 * site itself, captured by scripts/capture-onboarding.mjs as the seeded
 * screenshot learner: public/onboarding/desktop/<name>-<light|dark>.webp
 * (920 × 700 at 2×) in a browser window, and on phones
 * public/onboarding/mobile/… (390 × 700 at 3×) in a phone. Re-run the script to
 * refresh them; `name` is the file's name.
 */
const STEPS = [
  {
    name: "lesson",
    address: "courses/foundations",
    title: "See the idea, then practise it",
    text: "Every lesson explains one idea with visuals and worked examples. Practice then adapts to you: harder as you improve, gentler when you're stuck, with a hint whenever you want one.",
    control: "sound",
  },
  {
    name: "plan",
    address: "learn",
    title: "A plan for every day",
    text: "Your dashboard lines up what to do next: reviews that are due, extra practice on tricky topics and your next new lesson. Follow it and nothing you've learned slips away.",
  },
  {
    name: "path",
    address: "courses/foundations",
    title: "Choose your path",
    text: "Foundations is a sequence of short lessons, each building on the last. Pick how you'd like to move through them; you can switch any time.",
    control: "mode",
  },
  {
    name: "leagues",
    address: "leagues",
    title: "Friendly weekly leagues",
    text: "Every problem you solve earns XP. Each week the top of your league moves up, from Bronze towards Obsidian. Others only ever see your username.",
    control: "league",
  },
  {
    name: "updates",
    address: "settings",
    title: "Hear from us your way",
    text: "Reminders when reviews are due, a note at each milestone and, now and then, news about the course. Choose how they reach you: email, push, both or neither.",
    control: "updates",
  },
] as const;

const OPEN_EVENT = "fmc:open-onboarding";
const PHONE = "(max-width: 639.98px)";

/** Re-opens the welcome tour from anywhere (e.g. the account menu). */
export const openOnboarding = () => window.dispatchEvent(new Event(OPEN_EVENT));

const subscribePhone = (onChange: () => void) => {
  const mq = window.matchMedia(PHONE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
/** Phone-sized window: the tour then shows the site as it looks on a phone. */
const usePhone = () => useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);

/** The welcome tour, shown once to newly verified learners and replayable on demand. */
export function Onboarding() {
  const { user, verified } = useSession();
  const qc = useQueryClient();
  const [replay, setReplay] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // The step, and which way the learner is moving through the tour (for the slide).
  const [[step, direction], setPosition] = useState<[number, 1 | -1]>([0, 1]);
  // While a mode change is saving, the tour holds still so it can't be left half-applied.
  const [savingMode, setSavingMode] = useState(false);
  // Waits for a username: the prompt for one comes first.
  const firstVisit = verified && !!user && !!user.username && !user.onboarded && !dismissed;
  const open = firstVisit || replay;
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const onOpen = () => {
      setPosition([0, 1]);
      setReplay(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  const complete = useMutation({
    mutationFn: () => api.post<{ user: User }>("/me/onboarding/complete"),
    onSuccess: ({ user: u }) => qc.setQueryData(keys.me, u),
  });

  const close = () => {
    if (savingMode) return;
    if (firstVisit) complete.mutate();
    setDismissed(true);
    setReplay(false);
  };

  const last = step === STEPS.length - 1;
  const go = useCallback(
    (to: number) => {
      if (savingMode || to < 0 || to >= STEPS.length) return;
      setPosition(([from]) => (to === from ? [from, 1] : [to, to > from ? 1 : -1]));
    },
    [savingMode],
  );

  // Arrow keys step through the tour, unless they're being used inside a control.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [role=radiogroup], [role=switch]"))) return;
      if (e.key === "ArrowRight") go(step + 1);
      if (e.key === "ArrowLeft") go(step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step, go]);

  // A sideways swipe does the same on a touch screen.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      touch.current = t ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const from = touch.current;
      const t = e.changedTouches[0];
      touch.current = null;
      if (!from || !t) return;
      const dx = t.clientX - from.x;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(t.clientY - from.y) * 1.5) go(step + (dx < 0 ? 1 : -1));
    },
  };

  const current = STEPS[step]!;
  const shift = reduceMotion ? 0 : 20;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
        {...swipe}
        showCloseButton={false}
        className="flex h-[min(calc(100dvh-1.5rem),44rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:h-auto sm:max-h-[calc(100dvh-1.5rem)] sm:max-w-2xl lg:grid lg:h-[36rem] lg:max-w-[62rem] lg:grid-cols-[24rem_minmax(0,1fr)]"
      >
        <Stage step={step} />
        <DialogClose render={<Button variant="secondary" size="icon-sm" className="absolute top-3 right-3 rounded-full bg-background/70 shadow-sm backdrop-blur hover:bg-background" />}>
          <X />
          <span className="sr-only">Close</span>
        </DialogClose>

        <div className="flex min-h-0 flex-none flex-col max-sm:max-h-[calc(100%-7rem)] lg:order-first lg:flex-1">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-5 sm:px-7 sm:pt-6 lg:px-8 lg:pt-8">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Tour steps">
              {STEPS.map((s, i) => (
                <button
                  key={s.name}
                  type="button"
                  role="tab"
                  aria-selected={i === step}
                  aria-label={`Step ${i + 1} of ${STEPS.length}: ${s.title}`}
                  disabled={savingMode}
                  onClick={() => go(i)}
                  className="group -my-2 flex-1 py-2 lg:flex-none"
                >
                  <span className={cn("block h-1.5 rounded-full transition-all duration-300 lg:w-7", i === step ? "bg-primary lg:w-10" : i < step ? "bg-primary/40 group-hover:bg-primary/60" : "bg-muted-foreground/20 group-hover:bg-muted-foreground/40")} />
                </button>
              ))}
            </div>

            {/* The tallest step sets the height, so the buttons below don't move from step to step. */}
            <div className="mt-5 min-h-[23.75rem] sm:min-h-[15.5rem] lg:mt-7 lg:min-h-0">
              <AnimatePresence mode="wait" initial={false} custom={direction}>
                <motion.div
                  key={step}
                  custom={direction}
                  variants={{
                    enter: (d: number) => ({ opacity: 0, x: d * shift }),
                    centre: { opacity: 1, x: 0 },
                    exit: (d: number) => ({ opacity: 0, x: -d * shift }),
                  }}
                  initial="enter"
                  animate="centre"
                  exit="exit"
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="space-y-3"
                >
                  <p className="text-xs font-semibold tracking-widest text-primary uppercase">{step === 0 && user ? `Welcome, ${user.displayName.split(" ")[0]}` : `Step ${step + 1} of ${STEPS.length}`}</p>
                  <DialogTitle className="font-display text-[2rem] leading-[1.1] font-normal tracking-tight text-balance lg:text-[2.5rem]">{current.title}</DialogTitle>
                  <DialogDescription className="text-[0.9375rem] leading-relaxed text-pretty">{current.text}</DialogDescription>
                  {"control" in current && user && (
                    <div className="pt-2">
                      {current.control === "mode" ? (
                        <LearningModeSwitch mode={user.learningMode} variant="cards" confirm={false} onPendingChange={setSavingMode} className="gap-2.5 lg:grid-cols-1 [&>button]:p-3 sm:[&>button]:p-3.5" />
                      ) : current.control === "league" ? (
                        <LeagueJoin user={user} />
                      ) : current.control === "updates" ? (
                        <Updates user={user} />
                      ) : (
                        <LessonSounds />
                      )}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-5 pt-3 pb-5 sm:px-7 sm:pb-6 lg:px-8 lg:pb-8">
            {last ? (
              <span />
            ) : (
              <Button variant="ghost" onClick={close} disabled={savingMode} className="-ml-2.5 text-muted-foreground">
                Skip tour
              </Button>
            )}
            <div className="flex gap-2">
              {step > 0 && (
                <Button variant="outline" size="lg" onClick={() => go(step - 1)} disabled={savingMode} aria-label="Back">
                  <ArrowLeft /> <span className="max-sm:sr-only">Back</span>
                </Button>
              )}
              <Button size="lg" onClick={() => (last ? close() : go(step + 1))} disabled={savingMode} className="min-w-28">
                {last ? "Start learning" : "Next"} <ArrowRight />
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The picture side: the site in a browser window (or, on a phone, in a phone),
 * running off the edge of a wash of the brand's colours. Every step's picture is
 * mounted from the start, so moving between steps never waits on an image.
 */
function Stage({ step }: { step: number }) {
  const phone = usePhone();
  const theme = useTheme().resolvedTheme === "dark" ? "dark" : "light";
  const reduceMotion = useReducedMotion();
  return (
    <div aria-hidden className="relative min-h-28 flex-1 overflow-hidden bg-gradient-to-br from-primary/30 via-chart-5/15 to-chart-2/30 sm:aspect-[16/9] sm:flex-none lg:aspect-auto lg:h-full dark:from-primary/25 dark:via-chart-5/10 dark:to-chart-2/20">
      <div className="absolute -top-24 -right-16 size-72 rounded-full bg-chart-2/30 blur-3xl" />
      <div className="absolute -bottom-28 -left-20 size-80 rounded-full bg-primary/30 blur-3xl" />
      {STEPS.map((s, i) => (
        <motion.div
          key={s.name}
          className="absolute inset-0"
          initial={false}
          animate={{ opacity: i === step ? 1 : 0, y: i === step || reduceMotion ? 0 : 14, scale: i === step || reduceMotion ? 1 : 0.985 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          {phone ? (
            <PhoneFrame>
              <Image src={`/onboarding/mobile/${s.name}-${theme}.webp`} alt="" width={390} height={700} sizes="240px" priority={i === 0} loading={i === 0 ? undefined : "eager"} className="block h-auto w-full" />
            </PhoneFrame>
          ) : (
            <BrowserFrame address={s.address}>
              <Image src={`/onboarding/desktop/${s.name}-${theme}.webp`} alt="" width={920} height={700} sizes="640px" priority={i === 0} loading={i === 0 ? undefined : "eager"} className="block h-auto w-full" />
            </BrowserFrame>
          )}
        </motion.div>
      ))}
    </div>
  );
}

function BrowserFrame({ address, children }: { address: string; children: ReactNode }) {
  return (
    <div className="absolute top-7 left-7 w-[40rem] overflow-hidden rounded-xl lg:w-[43rem] bg-card shadow-2xl ring-1 shadow-primary/20 ring-foreground/10 lg:top-10 lg:left-10 dark:shadow-black/50">
      <div className="flex h-9 items-center gap-1.5 border-b bg-muted/60 px-3.5">
        <span className="size-2.5 rounded-full bg-foreground/15" />
        <span className="size-2.5 rounded-full bg-foreground/15" />
        <span className="size-2.5 rounded-full bg-foreground/15" />
        <span className="ml-3 flex h-5.5 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-background/80 px-2.5 text-[0.6875rem] text-muted-foreground ring-1 ring-foreground/5">
          <Lock className="size-2.5 shrink-0" />
          <span className="truncate">freemathcamp.app/{address}</span>
        </span>
        <span className="w-10" />
      </div>
      {children}
    </div>
  );
}

function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="absolute top-5 left-1/2 w-60 -translate-x-1/2 rounded-[2.25rem] bg-neutral-900 p-1.5 shadow-2xl ring-1 shadow-primary/25 ring-white/15 dark:shadow-black/60">
      <div className="overflow-hidden rounded-[1.9rem] bg-background">{children}</div>
    </div>
  );
}

/** The sounds practice makes when an answer is checked: on unless switched off here or in Settings, per device. */
function LessonSounds() {
  const on = useSoundEffects();
  const Icon = on ? Volume2 : VolumeX;
  return (
    <label htmlFor="tour-sounds" className="flex items-center gap-3 rounded-xl border-2 p-3.5 transition-colors has-data-checked:border-primary has-data-checked:bg-primary/[0.06]">
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg transition-colors", on ? "bg-chart-2/15 text-chart-2" : "bg-muted text-muted-foreground")}>
        <Icon className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Lesson sounds</span>
        <span className="block text-sm text-muted-foreground">A chime for a right answer and a sound for a wrong one. Change this any time in Settings.</span>
      </span>
      <Switch
        id="tour-sounds"
        aria-label="Play lesson sounds"
        checked={on}
        onCheckedChange={(next) => {
          setSoundEffectsEnabled(next);
          // Switched back on: play the chime, so it's clear what the switch is for.
          if (next) void playSound("correct");
        }}
      />
    </label>
  );
}

function LeagueJoin({ user }: { user: User }) {
  const optIn = useLeagueOptIn();
  return (
    <label htmlFor="tour-league" className="flex items-center gap-3 rounded-xl border-2 p-3.5 transition-colors has-data-checked:border-primary has-data-checked:bg-primary/[0.06]">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-chart-3/15 text-chart-3">
        <Trophy className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Join the weekly leagues</span>
        <span className="block text-sm text-muted-foreground">As @{user.username}. Change this any time in Settings.</span>
      </span>
      {optIn.isPending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      <Switch id="tour-league" aria-label="Compete in the weekly leagues" checked={optIn.isPending ? optIn.variables : user.leagueOptIn} disabled={optIn.isPending} aria-busy={optIn.isPending} onCheckedChange={(on) => optIn.mutate(on)} />
    </label>
  );
}

/** Why push can't be switched on here, where it can't. */
const PUSH_BLOCKED: Record<Exclude<PushState, "on" | "off">, string> = {
  denied: "Blocked in this browser's site settings.",
  unsupported: "Not supported by this browser.",
  "needs-install": "Add FreeMathCamp to your Home Screen first.",
};

/**
 * The two ways FreeMathCamp can reach a learner outside the site, each on or
 * off: optional emails for the account, and push for this browser alone (it's
 * the browser that asks for permission). What's sent on each is tuned in Settings.
 */
function Updates({ user }: { user: User }) {
  const applyUser = useApplyUser();
  const email = useMutation({
    mutationFn: (on: boolean) => api.patch<{ user: User }>("/me/preferences", { notifyEmailReminders: on }),
    onSuccess: ({ user: u }) => applyUser(u),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Couldn't save your email setting."),
  });
  const push = usePush();
  const state = push.state;
  const switching = push.enable.isPending || push.disable.isPending;
  const canPush = state === "on" || (state === "off" && push.available);
  const failed = (e: unknown) => toast.error(e instanceof ApiError || e instanceof Error ? e.message : "Couldn't change push on this device.");
  const emailOn = email.isPending ? email.variables : user.notifications.emailReminders;

  return (
    <div className="space-y-2.5">
      <label htmlFor="tour-email" className="flex items-center gap-3 rounded-xl border-2 p-3 transition-colors has-data-checked:border-primary has-data-checked:bg-primary/[0.06]">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg transition-colors", emailOn ? "bg-info/15 text-info" : "bg-muted text-muted-foreground")}>
          <Mail className="size-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Email</span>
          <span className="block text-sm text-muted-foreground">Reminders, summaries and news.</span>
        </span>
        {email.isPending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
        <Switch id="tour-email" aria-label="Get optional emails" checked={emailOn} disabled={email.isPending} aria-busy={email.isPending} onCheckedChange={(on) => email.mutate(on)} />
      </label>
      <label htmlFor="tour-push" className={cn("flex items-center gap-3 rounded-xl border-2 p-3 transition-colors has-data-checked:border-primary has-data-checked:bg-primary/[0.06]", !canPush && state && "border-dashed")}>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg transition-colors", state === "on" ? "bg-chart-2/15 text-chart-2" : "bg-muted text-muted-foreground")}>
          <BellRing className="size-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Push</span>
          <span className="block text-sm text-muted-foreground">
            {!state
              ? "Checking this device…"
              : state === "on" || state === "off"
                ? push.available || state === "on"
                  ? "On this device, even when the site is closed."
                  : "Not available yet."
                : PUSH_BLOCKED[state]}
          </span>
        </span>
        {switching && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
        <Switch
          id="tour-push"
          aria-label="Get push notifications on this device"
          checked={push.enable.isPending || (state === "on" && !push.disable.isPending)}
          disabled={!canPush || switching}
          aria-busy={switching}
          onCheckedChange={(on) => (on ? push.enable : push.disable).mutate(undefined, { onError: failed })}
        />
      </label>
      <p className="text-xs text-muted-foreground">Security emails always arrive. Change any of this, topic by topic, in Settings.</p>
    </div>
  );
}
