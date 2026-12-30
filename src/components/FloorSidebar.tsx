import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ChevronDown, ChevronUp, Moon, PlusCircle, Sun, Sunrise, Sunset } from 'lucide-react';
import { getFloorSpec } from '../data/units';
import { useShowcaseStore } from '../store/useShowcaseStore';
import { useQualityProfile } from '../utils/adaptiveQuality';
import { getTimePresetFromHour, TIME_PRESETS, TimePreset } from '../utils/timeEnvironment';

const PRESET_ICON: Record<TimePreset, React.FC<{ className?: string }>> = {
  morning: Sunrise,
  afternoon: Sun,
  evening: Sunset,
  night: Moon,
};

/** Map evenly spaced slider positions (0..3) smoothly onto preset hours (8.0, 14.0, 18.6, 22.0). */
function hourToSliderPos(hour: number): number {
  const stops = TIME_PRESETS.map((p) => p.hour);
  if (hour <= stops[0]) return 0;
  for (let i = 0; i < stops.length - 1; i++) {
    if (hour <= stops[i + 1]) {
      return i + (hour - stops[i]) / (stops[i + 1] - stops[i]);
    }
  }
  return stops.length - 1;
}

function sliderPosToHour(pos: number): number {
  const stops = TIME_PRESETS.map((p) => p.hour);
  const clamped = Math.max(0, Math.min(stops.length - 1, pos));
  const idx = Math.min(stops.length - 2, Math.floor(clamped));
  const frac = clamped - idx;
  return stops[idx] + (stops[idx + 1] - stops[idx]) * frac;
}

const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Overlays for Stage 1 (Tower) & Stage 2 (Cutaway Floor Plan):
 * 1. Floating Floor Hover Tooltip next to the hovered tower floor band
 * 2. Bottom-left explore prompt + discreet right time toggle & mobile quick links
 * 3. Right-side Architectural Spec Sidebar (desktop lg+) & collapsible Bottom Glass Sheet (< lg)
 */
export const FloorHoverOverlay: React.FC = () => {
  const viewStage = useShowcaseStore((s) => s.viewStage);
  const hoveredFloor = useShowcaseStore((s) => s.hoveredFloor);
  const hoverScreenPos = useShowcaseStore((s) => s.hoverScreenPos);
  const isZoomingToFloor = useShowcaseStore((s) => s.isZoomingToFloor);
  const isZoomingOutFromFloor = useShowcaseStore((s) => s.isZoomingOutFromFloor);
  const isTowerCameraBusy = isZoomingToFloor || isZoomingOutFromFloor;
  const timeOfDay = useShowcaseStore((s) => s.timeOfDay);
  const setTimeOfDay = useShowcaseStore((s) => s.setTimeOfDay);
  const setTimePreset = useShowcaseStore((s) => s.setTimePreset);
  const openFloorDirectly = useShowcaseStore((s) => s.openFloorDirectly);
  const { reducedMotion } = useQualityProfile();
  const activePreset = getTimePresetFromHour(timeOfDay);

  if (viewStage !== 'tower') return null;

  const spec = hoveredFloor ? getFloorSpec(hoveredFloor) : null;

  const clampedX = hoverScreenPos
    ? Math.min(Math.max(hoverScreenPos.x + 28, 24), window.innerWidth - 268)
    : 0;
  const clampedY = hoverScreenPos
    ? Math.min(Math.max(hoverScreenPos.y - 38, 72), window.innerHeight - 135)
    : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* Floating Floor Hover Card */}
      <AnimatePresence>
        {spec && hoverScreenPos && !isTowerCameraBusy && (
          <motion.div
            key={spec.floor}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, x: -6 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.18, ease: LUXURY_EASE }}
            style={{ left: clampedX, top: clampedY }}
            className="luxury-grain hairline-satin fixed flex items-stretch gap-3.5 border bg-[#09101d]/95 px-4 py-3 backdrop-blur-lg"
          >
            {/* Left Floor Number Column */}
            <div className="flex flex-col justify-center border-r border-white/15 pr-3.5">
              <span className="font-mono text-[8px] uppercase tracking-[0.22em] text-[#f5f2ed]/70">
                FLOOR
              </span>
              <span className="font-serif text-[32px] font-normal leading-none text-[#f5f2ed] tabular-nums">
                {spec.floor}
              </span>
            </div>

            {/* Right Unit Specs Column */}
            <div className="flex flex-col justify-center">
              <span className="font-serif text-[17px] leading-tight text-[#f5f2ed]">
                {spec.unitName}
              </span>
              <span className="mt-0.5 text-[10px] text-[#f5f2ed]/80">
                {spec.bedsLabel} Bed · {spec.bathsLabel} Bath · {spec.sqftLabel} sf
              </span>
              <span className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.18em]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    spec.status === 'AVAILABLE' ? 'bg-emerald-400' : 'bg-[#e2c590]'
                  }`}
                />
                <span
                  className={
                    spec.status === 'AVAILABLE' ? 'text-emerald-300' : 'text-[#e2c590]'
                  }
                >
                  {spec.status} · FROM {spec.priceShort}
                </span>
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bare floating icon-only continuous time-of-day environment slider */}
      <AnimatePresence>
        {!isTowerCameraBusy && (() => {
          const sliderPos = hourToSliderPos(timeOfDay);
          const fillPct = (sliderPos / (TIME_PRESETS.length - 1)) * 100;
          return (
            <motion.div
              key="tower-env-slider"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.28, ease: LUXURY_EASE }}
              className="pointer-events-auto fixed bottom-4 left-4 z-30 flex flex-col items-start gap-2 sm:bottom-6 sm:left-9"
            >
              <div className="hidden items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.2em] text-[#f5f2ed]/90 [text-shadow:0_1px_8px_rgba(0,0,0,0.82)] sm:flex">
                <PlusCircle className="h-3 w-3 text-[#f5f2ed]/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]" />
                <span>HOVER A FLOOR TO EXPLORE</span>
              </div>
              <div className="flex w-[224px] flex-col gap-1.5 sm:w-[320px]">
                {/* Icon-only stops dead-center above the 16px thumb centers and stop dots */}
                <div className="flex items-center justify-between">
                  {TIME_PRESETS.map((preset) => {
                    const Icon = PRESET_ICON[preset.id];
                    const active = activePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-label={preset.label}
                        aria-pressed={active}
                        title={preset.label}
                        onClick={() => setTimePreset(preset.id)}
                        className={`flex h-6 w-4 items-center justify-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          active
                            ? 'scale-110 text-[#f3dfb8] drop-shadow-[0_1px_6px_rgba(0,0,0,0.88)]'
                            : 'text-[#f5f2ed]/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.88)] hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 sm:h-[18px] sm:w-[18px]" />
                      </button>
                    );
                  })}
                </div>

                {/* Bare continuous smooth slider track with champagne fill & stop ticks */}
                <div className="relative flex h-6 items-center">
                  <div className="pointer-events-none absolute inset-x-2 h-[3px] rounded-full bg-[#f5f2ed]/45 shadow-[0_1px_6px_rgba(0,0,0,0.68)]">
                    <div
                      className="h-full rounded-full bg-[#f0d9ad] shadow-[0_0_8px_rgba(232,213,179,0.5)]"
                      style={{ width: `${fillPct}%` }}
                    />
                    {TIME_PRESETS.map((preset, i) => (
                      <span
                        key={preset.id}
                        style={{ left: `${(i / (TIME_PRESETS.length - 1)) * 100}%` }}
                        className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#091120]/85 ring-1 ring-[#f5f2ed]/80 shadow-[0_1px_4px_rgba(0,0,0,0.72)]"
                      />
                    ))}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={TIME_PRESETS.length - 1}
                    step={0.01}
                    value={sliderPos}
                    onChange={(e) => setTimeOfDay(sliderPosToHour(parseFloat(e.target.value)))}
                    aria-label="Time of day environment slider"
                    className="env-slider relative z-10"
                  />
                </div>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Mobile compact quick jumps */}
      <AnimatePresence>
        {!isTowerCameraBusy && (
          <motion.div
            key="tower-mobile-jumps"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.28, ease: LUXURY_EASE }}
            className="pointer-events-auto fixed bottom-4 right-4 flex items-center gap-1.5 md:hidden"
          >
            <button
              type="button"
              onClick={() => openFloorDirectly(19)}
              className="hairline-satin border bg-[#091120]/85 px-2.5 py-2 font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#f5f2ed]/90 backdrop-blur-md"
            >
              F19
            </button>
            <button
              type="button"
              onClick={() => openFloorDirectly(30)}
              className="hairline-satin border bg-[#091120]/85 px-2.5 py-2 font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#e2c590] backdrop-blur-md"
            >
              PH30
            </button>
            <button
              type="button"
              onClick={() => openFloorDirectly(31)}
              className="hairline-satin border bg-[#091120]/85 px-2.5 py-2 font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#e2c590] backdrop-blur-md"
            >
              PH31
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle bottom-right quick access (desktop/tablet) */}
      <AnimatePresence>
        {!isTowerCameraBusy && (
          <motion.div
            key="tower-desktop-jumps"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.28, ease: LUXURY_EASE }}
            className="pointer-events-auto fixed bottom-5 right-6 hidden items-center gap-4 sm:right-9 md:flex"
          >
            <button
              type="button"
              onClick={() => openFloorDirectly(19)}
              className="font-mono text-[8.5px] uppercase tracking-[0.2em] text-[#f5f2ed]/80 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#e2c590]"
            >
              FLOOR 19
            </button>
            <button
              type="button"
              onClick={() => openFloorDirectly(30)}
              className="font-mono text-[8.5px] uppercase tracking-[0.2em] text-[#f5f2ed]/80 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#e2c590]"
            >
              SKY PH 30
            </button>
            <button
              type="button"
              onClick={() => openFloorDirectly(31)}
              className="font-mono text-[8.5px] uppercase tracking-[0.2em] text-[#f5f2ed]/80 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#e2c590]"
            >
              SKY PH 31
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const FloorSpecSidebar: React.FC = () => {
  const viewStage = useShowcaseStore((s) => s.viewStage);
  const selectedFloor = useShowcaseStore((s) => s.selectedFloor);
  const openRoomView = useShowcaseStore((s) => s.openRoomView);
  const backToTower = useShowcaseStore((s) => s.backToTower);
  const openFloorDirectly = useShowcaseStore((s) => s.openFloorDirectly);
  const openBooking = useShowcaseStore((s) => s.openBooking);
  const { reducedMotion } = useQualityProfile();
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const lastFloorRef = useRef(selectedFloor);
  if (viewStage === 'floorplan') {
    lastFloorRef.current = selectedFloor;
  }
  const spec = getFloorSpec(lastFloorRef.current);

  return (
    <>
      <AnimatePresence>
        {viewStage === 'floorplan' && (
          <motion.aside
            key={`sidebar-${spec.floor}`}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.32, ease: LUXURY_EASE }}
            className="luxury-grain luxury-scroll hairline-satin pointer-events-auto fixed right-6 top-[78px] z-20 hidden max-h-[calc(100vh-104px)] w-[290px] flex-col overflow-y-auto border bg-[#091120]/85 p-5 backdrop-blur-xl lg:flex xl:right-8 xl:w-[308px]"
          >
        {/* Eyebrow */}
        <div className="font-mono text-[8.5px] uppercase tracking-[0.24em] text-[#e2c590]">
          FLOOR {spec.floor} · {spec.status}
        </div>

        {/* Large Serif Title */}
        <h1 className="mt-1 font-serif text-[32px] font-normal leading-[1.04] text-[#f5f2ed]">
          {spec.unitName}
        </h1>

        {/* 3-Column Metrics */}
        <div className="mt-3.5 grid grid-cols-3 gap-2 border-y border-white/15 py-2.5">
          <div>
            <div className="font-serif text-[22px] leading-none text-[#f5f2ed] tabular-nums">
              {spec.bedsLabel}
            </div>
            <div className="mt-1 font-mono text-[8px] uppercase tracking-[0.18em] text-[#f5f2ed]/70">
              BEDS
            </div>
          </div>
          <div>
            <div className="font-serif text-[22px] leading-none text-[#f5f2ed] tabular-nums">
              {spec.bathsLabel}
            </div>
            <div className="mt-1 font-mono text-[8px] uppercase tracking-[0.18em] text-[#f5f2ed]/70">
              BATHS
            </div>
          </div>
          <div>
            <div className="font-serif text-[22px] leading-none text-[#f5f2ed] tabular-nums">
              {spec.sqftLabel}
            </div>
            <div className="mt-1 font-mono text-[8px] uppercase tracking-[0.18em] text-[#f5f2ed]/70">
              SQ FT
            </div>
          </div>
        </div>

        {/* Price */}
        <div className="mt-3 flex items-baseline gap-2.5">
          <span className="font-mono text-[8.5px] uppercase tracking-[0.2em] text-[#f5f2ed]/70">
            FROM
          </span>
          <span className="font-serif text-[24px] leading-none text-[#f5f2ed] tabular-nums">
            {spec.priceFull}
          </span>
        </div>

        {/* Editorial summary */}
        <p className="mt-2 text-[10.5px] leading-[1.48] text-[#f5f2ed]/80">{spec.summary}</p>

        {/* Interactive Room Jump List */}
        <div className="mt-3.5 border-t border-white/15">
          {spec.rooms.map((rm) => (
            <button
              key={rm.id}
              type="button"
              onClick={() => openRoomView(rm.id)}
              className="group flex w-full items-center justify-between border-b border-white/10 py-2 text-left text-[10.5px] text-[#f5f2ed]/85 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <span className="h-1 w-1 rounded-full bg-[#e2c590]" />
                {rm.label}
              </span>
              <ArrowRight className="h-3 w-3 text-[#f5f2ed]/65 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-[#e2c590]" />
            </button>
          ))}
        </div>

        {/* Quick toggle between Residence A & Sky Penthouse */}
        <div className="mt-2.5 flex items-center gap-3 font-mono text-[8.5px] uppercase tracking-[0.18em]">
          <button
            type="button"
            onClick={() => openFloorDirectly(19)}
            className={
              !spec.isPenthouse
                ? 'text-[#e2c590]'
                : 'text-[#f5f2ed]/75 transition-colors hover:text-white'
            }
          >
            Residence A (19)
          </button>
          <span className="text-white/30">/</span>
          <button
            type="button"
            onClick={() => openFloorDirectly(31)}
            className={
              spec.isPenthouse
                ? 'text-[#e2c590]'
                : 'text-[#f5f2ed]/75 transition-colors hover:text-white'
            }
          >
            Sky Penthouse (31)
          </button>
        </div>

        {/* Bottom CTA row */}
        <div className="mt-3.5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={backToTower}
            className="border border-white/25 px-3 py-2.5 font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#f5f2ed]/90 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-white/55 hover:text-white"
          >
            BACK TO TOWER
          </button>
          <button
            type="button"
            onClick={openBooking}
            className="btn-luxury-sheen flex-1 bg-[#e8d5b3] px-3.5 py-2.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.2em] text-[#111318] hover:bg-[#f2e4c9]"
          >
            INQUIRE
          </button>
        </div>
      </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile / Tablet collapsible bottom glass sheet (< lg) */}
      <AnimatePresence>
        {viewStage === 'floorplan' && (
          <motion.aside
            key={`mobile-sheet-${spec.floor}`}
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
        transition={{ duration: reducedMotion ? 0.01 : 0.3, ease: LUXURY_EASE }}
        className="luxury-grain hairline-satin pointer-events-auto fixed inset-x-3 bottom-3 z-20 flex flex-col border bg-[#091120]/90 p-4 backdrop-blur-xl lg:hidden"
      >
        {/* Top row: Eyebrow, unit title, price & expand chevron */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[8px] uppercase tracking-[0.22em] text-[#e2c590]">
              FLOOR {spec.floor} · {spec.status}
            </div>
            <h2 className="mt-0.5 truncate font-serif text-[25px] font-normal leading-tight text-[#f5f2ed]">
              {spec.unitName}
            </h2>
            <div className="mt-0.5 text-[10.5px] text-[#f5f2ed]/80 tabular-nums">
              {spec.bedsLabel} Bed · {spec.bathsLabel} Bath · {spec.sqftLabel} sf
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="text-right">
              <div className="font-mono text-[7.5px] uppercase tracking-[0.18em] text-[#f5f2ed]/70">
                FROM
              </div>
              <div className="font-serif text-[21px] leading-none text-[#f5f2ed] tabular-nums">
                {spec.priceFull}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileExpanded((prev) => !prev)}
              aria-expanded={mobileExpanded}
              aria-label={mobileExpanded ? 'Collapse residence details' : 'Expand residence details'}
              className="flex h-8 w-8 items-center justify-center border border-white/20 text-[#f5f2ed]/85 transition-colors hover:border-[#e2c590] hover:text-[#e2c590]"
            >
              {mobileExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible editorial summary & Residence/Penthouse quick switch */}
        <AnimatePresence initial={false}>
          {mobileExpanded && (
            <motion.div
              key="mobile-sheet-details"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.28, ease: LUXURY_EASE }}
              className="overflow-hidden"
            >
              <p className="mt-2.5 border-t border-white/15 pt-2.5 text-[10.5px] leading-[1.48] text-[#f5f2ed]/80">
                {spec.summary}
              </p>
              <div className="mt-2.5 flex items-center gap-3 font-mono text-[8.5px] uppercase tracking-[0.18em]">
                <button
                  type="button"
                  onClick={() => openFloorDirectly(19)}
                  className={!spec.isPenthouse ? 'text-[#e2c590]' : 'text-[#f5f2ed]/75'}
                >
                  Residence A (19)
                </button>
                <span className="text-white/30">/</span>
                <button
                  type="button"
                  onClick={() => openFloorDirectly(31)}
                  className={spec.isPenthouse ? 'text-[#e2c590]' : 'text-[#f5f2ed]/75'}
                >
                  Sky Penthouse (31)
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable Room Jump Pills */}
        <div className="luxury-scroll-x mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
          {spec.rooms.map((rm) => (
            <button
              key={rm.id}
              type="button"
              onClick={() => openRoomView(rm.id)}
              className="inline-flex shrink-0 items-center gap-1.5 border border-white/20 bg-[#0f1a2d]/80 px-3 py-1.5 font-mono text-[8.5px] uppercase tracking-[0.16em] text-[#f5f2ed]/90 transition-colors hover:border-[#e2c590]/65 hover:text-white"
            >
              <span className="h-1 w-1 rounded-full bg-[#e2c590]" />
              {rm.shortLabel}
            </button>
          ))}
        </div>

        {/* Action Row */}
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={backToTower}
            className="border border-white/25 px-3 py-2 font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#f5f2ed]/90 transition-colors hover:border-white/55 hover:text-white"
          >
            BACK TO TOWER
          </button>
          <button
            type="button"
            onClick={openBooking}
            className="btn-luxury-sheen flex-1 bg-[#e8d5b3] px-3.5 py-2 font-mono text-[8.5px] font-semibold uppercase tracking-[0.2em] text-[#111318] hover:bg-[#f2e4c9]"
          >
            INQUIRE
          </button>
        </div>
      </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
};
