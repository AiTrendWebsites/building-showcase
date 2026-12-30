import { create } from 'zustand';
import { getFloorSpec, NavSection, ViewStage } from '../data/units';
import { TIME_PRESETS, TimePreset } from '../utils/timeEnvironment';

interface HoverScreenPos {
  x: number;
  y: number;
}

interface ShowcaseState {
  viewStage: ViewStage;
  activeNav: NavSection;
  selectedFloor: number;
  hoveredFloor: number | null;
  hoverScreenPos: HoverScreenPos | null;
  activeRoomId: string | null;
  isZoomingToFloor: boolean;
  zoomTargetFloor: number | null;
  isZoomingOutFromFloor: boolean;
  zoomOutOriginFloor: number | null;
  timeOfDay: number; // 6.0 (morning) to 23.0 (night), default blue-hour 19.1
  isBookingOpen: boolean;
  isTransitioningRoom: boolean;

  setHoveredFloor: (floor: number | null, pos?: HoverScreenPos | null) => void;
  selectFloorFromTower: (floor: number) => void;
  finishFloorZoom: () => void;
  finishZoomOut: () => void;
  openFloorDirectly: (floor: number) => void;
  openRoomView: (roomId: string) => void;
  backToFloorplan: () => void;
  backToTower: () => void;
  openAmenities: () => void;
  setTimeOfDay: (time: number) => void;
  setTimePreset: (preset: TimePreset) => void;
  openBooking: () => void;
  closeBooking: () => void;
}

let roomTimer: number | null = null;

function clearRoomTimer() {
  if (roomTimer !== null) {
    window.clearTimeout(roomTimer);
    roomTimer = null;
  }
}

export const useShowcaseStore = create<ShowcaseState>((set, get) => ({
  viewStage: 'tower',
  activeNav: 'residences',
  selectedFloor: 30,
  hoveredFloor: null,
  hoverScreenPos: null,
  activeRoomId: null,
  isZoomingToFloor: false,
  zoomTargetFloor: null,
  isZoomingOutFromFloor: false,
  zoomOutOriginFloor: null,
  timeOfDay: 19.1, // Signature blue-hour twilight default matching reference photo
  isBookingOpen: false,
  isTransitioningRoom: false,

  setHoveredFloor: (floor, pos = null) =>
    set({
      hoveredFloor: floor,
      hoverScreenPos: floor !== null ? pos : null,
    }),

  selectFloorFromTower: (floor) => {
    clearRoomTimer();
    const spec = getFloorSpec(floor);
    set({
      selectedFloor: floor,
      activeNav: spec.isPenthouse ? 'penthouses' : 'residences',
      hoveredFloor: null,
      hoverScreenPos: null,
      isZoomingToFloor: true,
      zoomTargetFloor: floor,
      isZoomingOutFromFloor: false,
      zoomOutOriginFloor: null,
      activeRoomId: null,
      isTransitioningRoom: false,
      viewStage: 'tower',
    });
  },

  finishFloorZoom: () => {
    clearRoomTimer();
    const target = get().zoomTargetFloor ?? get().selectedFloor;
    const spec = getFloorSpec(target);
    set({
      selectedFloor: target,
      activeNav: spec.isPenthouse ? 'penthouses' : 'residences',
      viewStage: 'floorplan',
      isZoomingToFloor: false,
      zoomTargetFloor: null,
      isZoomingOutFromFloor: false,
      zoomOutOriginFloor: null,
      activeRoomId: null,
      isTransitioningRoom: false,
    });
  },

  finishZoomOut: () =>
    set({
      isZoomingOutFromFloor: false,
      zoomOutOriginFloor: null,
    }),

  openFloorDirectly: (floor) => {
    if (get().viewStage === 'tower') {
      get().selectFloorFromTower(floor);
      return;
    }
    clearRoomTimer();
    const spec = getFloorSpec(floor);
    set({
      selectedFloor: floor,
      activeNav: spec.isPenthouse ? 'penthouses' : 'residences',
      viewStage: 'floorplan',
      isZoomingToFloor: false,
      zoomTargetFloor: null,
      isZoomingOutFromFloor: false,
      zoomOutOriginFloor: null,
      hoveredFloor: null,
      hoverScreenPos: null,
      activeRoomId: null,
      isTransitioningRoom: false,
    });
  },

  openRoomView: (roomId) => {
    clearRoomTimer();
    if (get().viewStage === 'room') {
      set({
        activeRoomId: roomId,
        isTransitioningRoom: false,
      });
      return;
    }
    set({
      activeRoomId: roomId,
      isTransitioningRoom: true,
    });
    roomTimer = window.setTimeout(() => {
      roomTimer = null;
      set({
        viewStage: 'room',
        isTransitioningRoom: false,
      });
    }, 660);
  },

  backToFloorplan: () => {
    clearRoomTimer();
    set({
      viewStage: 'floorplan',
      isZoomingOutFromFloor: false,
      zoomOutOriginFloor: null,
      activeRoomId: null,
      isTransitioningRoom: false,
    });
  },

  backToTower: () => {
    clearRoomTimer();
    const prevStage = get().viewStage;
    const shouldZoomOut = prevStage === 'floorplan' || prevStage === 'room';
    const originFloor = shouldZoomOut ? get().selectedFloor : null;
    set({
      viewStage: 'tower',
      activeNav: 'residences',
      isZoomingToFloor: false,
      zoomTargetFloor: null,
      isZoomingOutFromFloor: shouldZoomOut,
      zoomOutOriginFloor: originFloor,
      activeRoomId: null,
      hoveredFloor: null,
      hoverScreenPos: null,
      isTransitioningRoom: false,
    });
  },

  openAmenities: () => {
    clearRoomTimer();
    set({
      viewStage: 'amenities',
      activeNav: 'amenities',
      hoveredFloor: null,
      hoverScreenPos: null,
      isZoomingToFloor: false,
      zoomTargetFloor: null,
      isZoomingOutFromFloor: false,
      zoomOutOriginFloor: null,
      activeRoomId: null,
      isTransitioningRoom: false,
    });
  },

  setTimeOfDay: (time) => set({ timeOfDay: Math.max(6, Math.min(23, time)) }),
  setTimePreset: (preset) => {
    const found = TIME_PRESETS.find((p) => p.id === preset);
    if (found) set({ timeOfDay: found.hour });
  },

  openBooking: () => set({ isBookingOpen: true }),
  closeBooking: () => set({ isBookingOpen: false }),
}));

export function formatTimeShort(hoursFloat: number): string {
  const clamped = Math.max(6, Math.min(23, hoursFloat));
  const h24 = Math.floor(clamped);
  const mins = Math.round((clamped - h24) * 60);
  const nh = mins === 60 ? h24 + 1 : h24;
  const nm = mins === 60 ? 0 : mins;
  const suffix = nh >= 12 ? 'PM' : 'AM';
  const h12 = nh % 12 === 0 ? 12 : nh % 12;
  return `${h12}:${nm.toString().padStart(2, '0')} ${suffix}`;
}
