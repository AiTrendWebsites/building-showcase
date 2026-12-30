import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle2 } from 'lucide-react';
import { useShowcaseStore } from '../store/useShowcaseStore';
import { getFloorSpec } from '../data/units';
import { useQualityProfile } from '../utils/adaptiveQuality';

const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const BookingDrawer: React.FC = () => {
  const isBookingOpen = useShowcaseStore((s) => s.isBookingOpen);
  const selectedFloor = useShowcaseStore((s) => s.selectedFloor);
  const closeBooking = useShowcaseStore((s) => s.closeBooking);
  const { reducedMotion } = useQualityProfile();

  const [residenceFloor, setResidenceFloor] = useState(selectedFloor);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (isBookingOpen) {
      setResidenceFloor(selectedFloor);
      setSubmitted(false);
    }
  }, [isBookingOpen, selectedFloor]);

  useEffect(() => {
    if (!isBookingOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBooking();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isBookingOpen, closeBooking]);

  const spec = getFloorSpec(residenceFloor);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setSubmitted(true);
  };

  return (
    <AnimatePresence>
      {isBookingOpen && (
        <motion.div
          key="inquire-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.28, ease: LUXURY_EASE }}
          onClick={closeBooking}
          className="fixed inset-0 z-50 flex justify-end bg-[#04070d]/70 backdrop-blur-md"
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="inquiry-heading"
            initial={reducedMotion ? { opacity: 0 } : { x: '100%' }}
            animate={reducedMotion ? { opacity: 1 } : { x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { x: '100%' }}
            transition={{ duration: reducedMotion ? 0.01 : 0.4, ease: LUXURY_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="luxury-grain luxury-scroll hairline-satin relative flex h-full w-full max-w-[420px] flex-col overflow-y-auto border-l bg-[#0b0f17]/95 p-7 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between border-b border-white/15 pb-5">
              <div>
                <div className="font-mono text-[9px] uppercase tracking-[0.24em] text-[#e2c590]">
                  PRIVATE SALES GALLERY
                </div>
                <h2
                  id="inquiry-heading"
                  className="mt-1 font-serif text-3xl font-normal text-[#f5f2ed]"
                >
                  Private Inquiry
                </h2>
              </div>
              <button
                type="button"
                onClick={closeBooking}
                aria-label="Close inquiry drawer"
                className="flex h-8 w-8 items-center justify-center border border-white/25 text-[#f5f2ed]/85 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#e2c590] hover:text-[#e2c590]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {submitted ? (
              <motion.div
                initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reducedMotion ? 0.01 : 0.38, ease: LUXURY_EASE }}
                className="my-auto flex flex-col items-center py-12 text-center"
              >
                <CheckCircle2 className="h-10 w-10 text-[#e2c590]" />
                <h3 className="mt-4 font-serif text-2xl text-[#f5f2ed]">
                  Inquiry Received
                </h3>
                <p className="mt-2 max-w-xs text-xs leading-relaxed text-[#f5f2ed]/80">
                  Thank you, {name}. A dedicated advisor will reach out regarding{' '}
                  <span className="text-[#e2c590]">
                    Floor {spec.floor} · {spec.unitName}
                  </span>{' '}
                  ({spec.priceFull}).
                </p>
                <button
                  type="button"
                  onClick={closeBooking}
                  className="btn-luxury-sheen mt-7 bg-[#e8d5b3] px-7 py-2.5 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#111318] hover:bg-[#f2e4c9]"
                >
                  RETURN
                </button>
              </motion.div>
            ) : (
              <motion.form
                onSubmit={handleSubmit}
                initial={reducedMotion ? 'visible' : 'hidden'}
                animate="visible"
                variants={{
                  hidden: {},
                  visible: {
                    transition: {
                      staggerChildren: reducedMotion ? 0 : 0.055,
                      delayChildren: reducedMotion ? 0 : 0.08,
                    },
                  },
                }}
                className="mt-6 flex flex-1 flex-col gap-5"
              >
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: LUXURY_EASE } },
                  }}
                >
                  <label
                    htmlFor="inquiry-residence"
                    className="mb-2 block font-mono text-[9px] uppercase tracking-[0.2em] text-[#f5f2ed]/75"
                  >
                    Residence of Interest
                  </label>
                  <select
                    id="inquiry-residence"
                    value={residenceFloor}
                    onChange={(e) => setResidenceFloor(Number(e.target.value))}
                    className="w-full border border-white/20 bg-black/45 px-4 py-3 text-xs text-[#f5f2ed] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#e2c590] focus:outline-none"
                  >
                    {![4, 8, 19, 21, 24, 30, 31].includes(residenceFloor) && (
                      <option value={residenceFloor} className="bg-[#0c0f15]">
                        Floor {spec.floor} · {spec.unitName} — {spec.sqftLabel} sf ({spec.priceFull})
                      </option>
                    )}
                    <option value={4} className="bg-[#0c0f15]">
                      Floor 4 · Residence B — 2,040 sf ($1.48M)
                    </option>
                    <option value={8} className="bg-[#0c0f15]">
                      Floor 8 · Residence B — 2,040 sf ($1.66M)
                    </option>
                    <option value={19} className="bg-[#0c0f15]">
                      Floor 19 · Residence A — 2,180 sf ($2.16M)
                    </option>
                    <option value={21} className="bg-[#0c0f15]">
                      Floor 21 · Residence A — 2,180 sf ($2.25M)
                    </option>
                    <option value={24} className="bg-[#0c0f15]">
                      Floor 24 · Residence A — 2,180 sf ($2.38M)
                    </option>
                    <option value={30} className="bg-[#0c0f15]">
                      Floor 30 · Corner Penthouse — 3,890 sf ($5.6M)
                    </option>
                    <option value={31} className="bg-[#0c0f15]">
                      Floor 31 · Sky Penthouse — 4,890 sf ($7.2M)
                    </option>
                  </select>
                </motion.div>

                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: LUXURY_EASE } },
                  }}
                >
                  <label
                    htmlFor="inquiry-name"
                    className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.2em] text-[#f5f2ed]/75"
                  >
                    Full Name
                  </label>
                  <input
                    id="inquiry-name"
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full border border-white/20 bg-black/45 px-4 py-2.5 text-xs text-[#f5f2ed] placeholder:text-[#f5f2ed]/50 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#e2c590] focus:outline-none"
                  />
                </motion.div>

                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: LUXURY_EASE } },
                  }}
                >
                  <label
                    htmlFor="inquiry-email"
                    className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.2em] text-[#f5f2ed]/75"
                  >
                    Email
                  </label>
                  <input
                    id="inquiry-email"
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full border border-white/20 bg-black/45 px-4 py-2.5 text-xs text-[#f5f2ed] placeholder:text-[#f5f2ed]/50 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#e2c590] focus:outline-none"
                  />
                </motion.div>

                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: LUXURY_EASE } },
                  }}
                >
                  <label
                    htmlFor="inquiry-phone"
                    className="mb-1.5 block font-mono text-[9px] uppercase tracking-[0.2em] text-[#f5f2ed]/75"
                  >
                    Phone (Optional)
                  </label>
                  <input
                    id="inquiry-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (305) 555-0194"
                    className="w-full border border-white/20 bg-black/45 px-4 py-2.5 text-xs text-[#f5f2ed] placeholder:text-[#f5f2ed]/50 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#e2c590] focus:outline-none"
                  />
                </motion.div>

                <div className="mt-auto pt-4">
                  <button
                    type="submit"
                    className="btn-luxury-sheen w-full bg-[#e8d5b3] py-3.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#111318] hover:bg-[#f2e4c9]"
                  >
                    REQUEST PRIVATE VIEWING
                  </button>
                </div>
              </motion.form>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
