import React from 'react';
import { motion } from 'framer-motion';
import { useShowcaseStore } from '../store/useShowcaseStore';
import { NavSection } from '../data/units';
import { useQualityProfile } from '../utils/adaptiveQuality';

/**
 * TopNav
 * Minimal sharp-edged luxury navigation bar:
 * - Left: bordered monogram square [R] + THE RESERVE + WATERFRONT LIVING
 * - Right: crisp uppercase inline links (RESIDENCES / PENTHOUSES / AMENITIES) + warm champagne INQUIRE button
 */
export const TopNav: React.FC = () => {
  const viewStage = useShowcaseStore((s) => s.viewStage);
  const activeNav = useShowcaseStore((s) => s.activeNav);
  const backToTower = useShowcaseStore((s) => s.backToTower);
  const openFloorDirectly = useShowcaseStore((s) => s.openFloorDirectly);
  const openAmenities = useShowcaseStore((s) => s.openAmenities);
  const openBooking = useShowcaseStore((s) => s.openBooking);
  const { reducedMotion } = useQualityProfile();

  const isLightBackdrop = viewStage === 'tower';

  const handleNav = (section: NavSection) => {
    if (section === 'residences') {
      backToTower();
    } else if (section === 'penthouses') {
      openFloorDirectly(31);
    } else {
      openAmenities();
    }
  };

  return (
    <header
      className={`pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-5 py-4 sm:px-9 transition-colors duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isLightBackdrop
          ? 'bg-gradient-to-b from-[#08192e]/60 via-[#08192e]/25 to-transparent'
          : 'bg-gradient-to-b from-[#070a10]/95 via-[#070a10]/60 to-transparent'
      }`}
    >
      {/* Left Brand Mark */}
      <button
        type="button"
        onClick={backToTower}
        className="pointer-events-auto flex items-center gap-3 text-left transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-85"
      >
        <span className="flex h-6 w-6 items-center justify-center border border-[#f5f2ed]/80 bg-[#08101c]/20 font-serif text-[13px] font-medium leading-none text-[#f5f2ed] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
          R
        </span>
        <span className="flex items-baseline gap-2.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.28em] text-[#f5f2ed]">
            THE RESERVE
          </span>
          <span className="hidden font-mono text-[8.5px] uppercase tracking-[0.24em] text-[#f5f2ed]/80 sm:inline">
            WATERFRONT LIVING
          </span>
        </span>
      </button>

      {/* Right Navigation Links + Warm Champagne INQUIRE Button */}
      <nav aria-label="Primary" className="pointer-events-auto flex items-center gap-5 sm:gap-7">
        {(
          [
            { id: 'residences', label: 'RESIDENCES' },
            { id: 'penthouses', label: 'PENTHOUSES' },
            { id: 'amenities', label: 'AMENITIES' },
          ] as { id: NavSection; label: string }[]
        ).map((item) => {
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`relative hidden py-1 text-[9.5px] uppercase tracking-[0.22em] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:inline-flex ${
                isActive
                  ? 'font-medium text-[#f5f2ed]'
                  : 'text-[#f5f2ed]/80 hover:text-white'
              }`}
            >
              {item.label}
              {isActive &&
                (reducedMotion ? (
                  <span className="absolute inset-x-0 -bottom-0.5 h-px bg-[#e2c590]" />
                ) : (
                  <motion.span
                    layoutId="top-nav-active-rule"
                    transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-x-0 -bottom-0.5 h-px bg-[#e2c590]"
                  />
                ))}
            </button>
          );
        })}

        <button
          type="button"
          onClick={openBooking}
          className="btn-luxury-sheen bg-[#e8d5b3] px-4 py-2 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#111318] shadow-[0_6px_20px_rgba(0,0,0,0.32)] hover:bg-[#f2e4c9]"
        >
          INQUIRE
        </button>
      </nav>
    </header>
  );
};
