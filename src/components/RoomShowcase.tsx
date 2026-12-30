import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { getFloorSpec } from '../data/units';
import { useShowcaseStore } from '../store/useShowcaseStore';
import { useQualityProfile } from '../utils/adaptiveQuality';

const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * RoomShowcase
 * Full-bleed photorealistic architectural interior room view:
 * - Renders sibling room photographs stacked with pure CSS opacity crossfade
 *   (zero flash, no nested AnimatePresence exit stalls during rapid stage switches)
 * - Freezes displayed floor/room while exiting so navigating directly to PENTHOUSES
 *   never flashes Floor 31 text during fade-out
 * - Subtle mouse-driven parallax drift + delicate slow Ken Burns breathing zoom
 */
export const RoomShowcase: React.FC = () => {
  const viewStage = useShowcaseStore((s) => s.viewStage);
  const storeFloor = useShowcaseStore((s) => s.selectedFloor);
  const storeRoomId = useShowcaseStore((s) => s.activeRoomId);
  const openRoomView = useShowcaseStore((s) => s.openRoomView);
  const backToFloorplan = useShowcaseStore((s) => s.backToFloorplan);
  const openBooking = useShowcaseStore((s) => s.openBooking);
  const { reducedMotion, isMobile } = useQualityProfile();

  // Hold the active floor & room steady while unmounting/exiting to prevent text flashes
  const frozenRef = useRef({ floor: storeFloor, roomId: storeRoomId });
  if (viewStage === 'room') {
    frozenRef.current = { floor: storeFloor, roomId: storeRoomId };
  }
  const selectedFloor = frozenRef.current.floor;
  const activeRoomId = frozenRef.current.roomId;

  const spec = useMemo(() => getFloorSpec(selectedFloor), [selectedFloor]);
  const room = useMemo(
    () => spec.rooms.find((r) => r.id === activeRoomId) ?? spec.rooms[0],
    [spec, activeRoomId]
  );

  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const parallaxActive = !reducedMotion && !isMobile;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!parallaxActive) return;
    const nx = (e.clientX / window.innerWidth - 0.5) * 2;
    const ny = (e.clientY / window.innerHeight - 0.5) * 2;
    setParallax({ x: -nx * 14, y: -ny * 8 });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.35, ease: LUXURY_EASE }}
      onMouseMove={handleMouseMove}
      className="luxury-grain fixed inset-0 z-10 overflow-hidden bg-[#080a10]"
    >
      {/* Stacked sibling room layers with pure CSS crossfade (instant switch, zero nested exit race) */}
      <motion.div
        animate={
          reducedMotion || !parallaxActive
            ? { scale: 1, x: 0, y: 0 }
            : { scale: 1.045, x: parallax.x, y: parallax.y }
        }
        transition={
          reducedMotion
            ? { duration: 0.01 }
            : {
                scale: { duration: 0.7, ease: LUXURY_EASE },
                x: { type: 'spring', stiffness: 65, damping: 24 },
                y: { type: 'spring', stiffness: 65, damping: 24 },
              }
        }
        className="absolute inset-0"
      >
        {spec.rooms.map((rm) => {
          const isActive = rm.id === room.id;
          const imgFailed = failedUrls[rm.renderUrl];
          return imgFailed ? (
            <div
              key={rm.id}
              aria-hidden={!isActive}
              className={`absolute inset-0 bg-[radial-gradient(ellipse_at_60%_35%,#1d3154_0%,#0d1729_48%,#060911_100%)] transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            />
          ) : (
            <img
              key={rm.id}
              src={rm.renderUrl}
              alt={rm.label}
              aria-hidden={!isActive}
              draggable={false}
              onError={() =>
                setFailedUrls((prev) => ({ ...prev, [rm.renderUrl]: true }))
              }
              className={`absolute inset-0 h-full w-full select-none object-cover object-center transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
              } ${reducedMotion ? '' : 'ken-burns-slow'}`}
            />
          );
        })}
      </motion.div>

      {/* Architectural vignette top & bottom for effortless text legibility (>= 4.5:1) */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06080e]/90 via-[#06080e]/10 to-[#06080e]/45" />

      {/* Bottom HUD bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col justify-between gap-4 px-5 pb-5 sm:px-9 sm:pb-7 lg:flex-row lg:items-end">
        {/* Bottom-Left: Back to Floor Plan + Eyebrow + Serif Title */}
        <motion.div
          key={`room-meta-${room.id}`}
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.44, ease: LUXURY_EASE }}
          className="pointer-events-auto flex flex-col items-start"
        >
          <button
            type="button"
            onClick={backToFloorplan}
            className="mb-2 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.22em] text-[#f5f2ed]/85 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#e2c590]"
          >
            <ArrowLeft className="h-3 w-3" />
            BACK TO FLOOR PLAN
          </button>
          <div className="font-mono text-[9px] uppercase tracking-[0.24em] text-[#e2c590]">
            {room.eyebrow}
          </div>
          <h1 className="mt-0.5 font-serif text-4xl font-normal leading-none tracking-tight text-[#f5f2ed] sm:text-[44px]">
            {room.label}
          </h1>
        </motion.div>

        {/* Bottom-Right: Room Tabs + Champagne INQUIRE Button */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div className="hairline-satin flex flex-wrap items-center border bg-[#090d14]/85 p-1 backdrop-blur-md">
            {spec.rooms.map((rm) => {
              const active = rm.id === room.id;
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => openRoomView(rm.id)}
                  className={`px-3.5 py-2 font-mono text-[9px] uppercase tracking-[0.18em] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    active
                      ? 'bg-[#f5f2ed] font-semibold text-[#0c0e12]'
                      : 'text-[#f5f2ed]/80 hover:text-white'
                  }`}
                >
                  {rm.shortLabel}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={openBooking}
            className="btn-luxury-sheen bg-[#e2c590] px-5 py-2.5 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#0d0e12] hover:bg-[#ecd3a4]"
          >
            INQUIRE
          </button>
        </div>
      </div>
    </motion.div>
  );
};
