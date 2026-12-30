import React, { useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Scene } from './components/Scene';
import { TopNav } from './components/TopNav';
import { FloorHoverOverlay, FloorSpecSidebar } from './components/FloorSidebar';
import { RoomShowcase } from './components/RoomShowcase';
import { AmenitiesView } from './components/AmenitiesView';
import { BookingDrawer } from './components/BookingDrawer';
import { useShowcaseStore } from './store/useShowcaseStore';
import { useQualityProfile } from './utils/adaptiveQuality';

export function App() {
  const viewStage = useShowcaseStore((s) => s.viewStage);
  const backToFloorplan = useShowcaseStore((s) => s.backToFloorplan);
  const backToTower = useShowcaseStore((s) => s.backToTower);
  const isBookingOpen = useShowcaseStore((s) => s.isBookingOpen);
  const isZoomingToFloor = useShowcaseStore((s) => s.isZoomingToFloor);
  const isZoomingOutFromFloor = useShowcaseStore((s) => s.isZoomingOutFromFloor);
  const isTransitioningRoom = useShowcaseStore((s) => s.isTransitioningRoom);
  const { enableMotionBlur, reducedMotion } = useQualityProfile();

  const showPeripheralVeil =
    (isZoomingToFloor || isZoomingOutFromFloor || isTransitioningRoom) &&
    enableMotionBlur &&
    !reducedMotion;

  // Escape key steps smoothly back one stage (Room -> Floorplan -> Tower)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isBookingOpen) return;
      if (viewStage === 'room') backToFloorplan();
      else if (viewStage === 'floorplan' || viewStage === 'amenities') backToTower();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewStage, isBookingOpen, backToFloorplan, backToTower]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#080a10]">
      {/* Live 3D WebGL stage (Waterfront Tower & Cutaway Doll-Houses) */}
      <Scene />

      {/* Subtle peripheral motion-blur veil during zoom-in, zoom-out & room swoop (center & UI remain crisp) */}
      <div
        aria-hidden="true"
        className={`motion-blur-veil pointer-events-none fixed inset-0 z-10 ${
          showPeripheralVeil
            ? isZoomingOutFromFloor
              ? 'opacity-90'
              : 'opacity-45'
            : 'opacity-0'
        }`}
      />

      {/* Minimal persistent top architectural navigation */}
      <TopNav />

      {/* Stage 1 & 2 overlays */}
      <FloorHoverOverlay />
      <FloorSpecSidebar />

      {/* Stage 3: Full-bleed photorealistic room views & Amenities */}
      <AnimatePresence>
        {viewStage === 'room' && <RoomShowcase key="room-stage" />}
        {viewStage === 'amenities' && <AmenitiesView key="amenities-stage" />}
      </AnimatePresence>

      {/* Private Inquiry slide-over drawer */}
      <BookingDrawer />
    </main>
  );
}

export default App;
