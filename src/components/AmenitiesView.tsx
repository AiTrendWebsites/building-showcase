import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { AMENITY_HIGHLIGHTS } from '../data/units';
import { useShowcaseStore } from '../store/useShowcaseStore';
import { useQualityProfile } from '../utils/adaptiveQuality';

const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const AmenitiesView: React.FC = () => {
  const backToTower = useShowcaseStore((s) => s.backToTower);
  const openBooking = useShowcaseStore((s) => s.openBooking);
  const { reducedMotion } = useQualityProfile();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.48, ease: LUXURY_EASE }}
      className="luxury-grain fixed inset-0 z-10 overflow-hidden bg-[#080a10]"
    >
      {imgFailed ? (
        <div className="h-full w-full bg-[radial-gradient(ellipse_at_55%_40%,#17325c_0%,#0b172c_52%,#060911_100%)]" />
      ) : (
        <img
          src="/renders/amenities-pool.jpg"
          alt="Waterfront infinity pool deck and arrival colonnade"
          onError={() => setImgFailed(true)}
          className={`h-full w-full select-none object-cover object-center ${
            reducedMotion ? '' : 'ken-burns-slow'
          }`}
          draggable={false}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06080e]/95 via-[#06080e]/35 to-[#06080e]/60" />

      <div className="luxury-scroll fixed inset-x-0 bottom-0 z-20 flex max-h-[calc(100vh-76px)] flex-col gap-5 overflow-y-auto px-5 pb-6 sm:px-9 sm:pb-8 lg:flex-row lg:items-end lg:justify-between">
        <motion.div
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.55, ease: LUXURY_EASE }}
          className="max-w-lg"
        >
          <button
            type="button"
            onClick={backToTower}
            className="mb-3 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.22em] text-[#f5f2ed]/85 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#e2c590]"
          >
            <ArrowLeft className="h-3 w-3" />
            BACK TO TOWER
          </button>
          <div className="font-mono text-[9px] uppercase tracking-[0.24em] text-[#e2c590]">
            WATERFRONT COLLECTION · LEVEL P1
          </div>
          <h1 className="mt-1 font-serif text-4xl font-normal text-[#f5f2ed] sm:text-5xl">
            Amenities & Arrival
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#f5f2ed]/85">
            Four floors of curated coastal calm spanning the glowing travertine arrival
            colonnade, bayfront infinity pool deck, private wellness spa, and residents’
            twilight salon.
          </p>
          <button
            type="button"
            onClick={openBooking}
            className="btn-luxury-sheen mt-4 inline-flex bg-[#e2c590] px-5 py-2.5 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#0d0e12] hover:bg-[#ecd3a4] xl:hidden"
          >
            INQUIRE
          </button>
        </motion.div>

        <motion.div
          initial={reducedMotion ? 'visible' : 'hidden'}
          animate="visible"
          variants={{
            hidden: {},
            visible: {
              transition: {
                staggerChildren: reducedMotion ? 0 : 0.075,
                delayChildren: reducedMotion ? 0 : 0.12,
              },
            },
          }}
          className="hairline-satin grid max-w-xl grid-cols-1 gap-px border bg-white/15 backdrop-blur-md sm:grid-cols-2"
        >
          {AMENITY_HIGHLIGHTS.map((item) => (
            <motion.div
              key={item.code}
              variants={{
                hidden: { opacity: 0, y: 12 },
                visible: {
                  opacity: 1,
                  y: 0,
                  transition: { duration: reducedMotion ? 0.01 : 0.45, ease: LUXURY_EASE },
                },
              }}
              className="bg-[#0a0f18]/90 p-4 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#0e1522]/95"
            >
              <div className="font-mono text-[9px] tracking-[0.2em] text-[#e2c590]">
                {item.code}
              </div>
              <div className="mt-1 font-serif text-lg text-[#f5f2ed]">{item.title}</div>
              <p className="mt-1 text-[10px] leading-relaxed text-[#f5f2ed]/80">
                {item.detail}
              </p>
            </motion.div>
          ))}
        </motion.div>

        <motion.button
          type="button"
          onClick={openBooking}
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.48, delay: reducedMotion ? 0 : 0.25, ease: LUXURY_EASE }}
          className="btn-luxury-sheen hidden shrink-0 bg-[#e2c590] px-6 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#0d0e12] hover:bg-[#ecd3a4] xl:block"
        >
          INQUIRE
        </motion.button>
      </div>
    </motion.div>
  );
};
