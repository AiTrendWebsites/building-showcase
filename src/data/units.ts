export type ViewStage = 'tower' | 'floorplan' | 'room' | 'amenities';
export type NavSection = 'residences' | 'penthouses' | 'amenities';

export interface RoomViewSpec {
  id: string;
  label: string;
  shortLabel: string;
  eyebrow: string;
  subtitle: string;
  renderUrl: string;
  /** 3D position on the cutaway dollhouse where the interactive pin sits */
  pinPosition: [number, number, number];
  /** Camera position target nudge when zooming into this room before fade */
  zoomTarget: [number, number, number];
}

export interface FloorResidenceSpec {
  floor: number;
  isPenthouse: boolean;
  unitName: string;
  status: 'AVAILABLE' | 'RESERVED' | 'LAST RELEASE';
  bedsLabel: string;
  bathsLabel: string;
  sqftLabel: string;
  priceShort: string;
  priceFull: string;
  exposure: string;
  summary: string;
  cutawayType: 'residence-a' | 'sky-penthouse';
  rooms: RoomViewSpec[];
}

export const FLOOR_MIN = 1;
export const FLOOR_MAX = 31;

function makeResidenceA(floor: number): FloorResidenceSpec {
  const isLower = floor <= 9;
  const isCorner = floor >= 24;
  const priceNum = isLower
    ? (1.35 + (floor - 1) * 0.044).toFixed(2)
    : (1.75 + (floor - 10) * 0.045).toFixed(2);
  const unitName = isLower
    ? 'Bay Terrace Residence'
    : isCorner
      ? 'Residence A · High Floor'
      : 'Residence A';
  const shortTitle = isLower ? 'Residence B' : 'Residence A';
  const status: FloorResidenceSpec['status'] =
    floor === 22 || floor === 15 || floor === 6 ? 'RESERVED' : 'AVAILABLE';

  return {
    floor,
    isPenthouse: false,
    unitName: shortTitle,
    status,
    bedsLabel: '2',
    bathsLabel: '2.5',
    sqftLabel: isLower ? '2,040' : '2,180',
    priceShort: `$${priceNum}M`,
    priceFull: `$${priceNum}M`,
    exposure: isLower
      ? 'Palm Promenade & Bay · West & North'
      : `${floor >= 22 ? 'Panoramic' : 'Direct'} Bay · West & North`,
    summary: isLower
      ? 'A serene lower-level waterfront residence overlooking the palm-lined travertine colonnade and bay promenade, finished in wide-plank pale white oak, honed travertine, and floor-to-ceiling glazing.'
      : 'A sun-washed two-bedroom corner residence featuring wide-plank pale white oak, floor-to-ceiling bay glazing, a sculpted living & dining salon, and a honed travertine primary bath.',
    cutawayType: 'residence-a',
    rooms: [
      {
        id: 'living-kitchen',
        label: 'Living & Kitchen',
        shortLabel: 'LIVING & KITCHEN',
        eyebrow: `FLOOR ${floor} · ${unitName.toUpperCase()}`,
        subtitle: 'Open-plan bay salon · Curved bouclé lounge · White oak island',
        renderUrl: '/renders/living-kitchen.jpg',
        pinPosition: [-0.25, 1.55, -1.2],
        zoomTarget: [-0.25, 0.7, -1.0],
      },
      {
        id: 'primary-bedroom',
        label: 'Primary Bedroom',
        shortLabel: 'PRIMARY BEDROOM',
        eyebrow: `FLOOR ${floor} · ${unitName.toUpperCase()}`,
        subtitle: 'Corner glazing · Sheer linen drapery · Private bay terrace',
        renderUrl: '/renders/primary-bedroom.jpg',
        pinPosition: [-5.15, 1.55, -1.32],
        zoomTarget: [-4.95, 0.8, -1.2],
      },
      {
        id: 'primary-bath',
        label: 'Primary Bath',
        shortLabel: 'PRIMARY BATH',
        eyebrow: `FLOOR ${floor} · ${unitName.toUpperCase()}`,
        subtitle: 'Honed travertine · Freestanding soaking tub · Backlit twin mirrors',
        renderUrl: '/renders/primary-bath.jpg',
        pinPosition: [-3.9, 1.48, 2.08],
        zoomTarget: [-3.85, 0.7, 1.9],
      },
    ],
  };
}

function makeSkyPenthouse(floor: number): FloorResidenceSpec {
  const isCrown = floor === 31;
  return {
    floor,
    isPenthouse: true,
    unitName: isCrown ? 'Sky Penthouse' : 'Corner Penthouse',
    status: 'AVAILABLE',
    bedsLabel: isCrown ? '4' : '3',
    bathsLabel: isCrown ? '4.5' : '3.5',
    sqftLabel: isCrown ? '4,890' : '3,890',
    priceShort: isCrown ? '$7.2M' : '$5.6M',
    priceFull: isCrown ? '$7.2M' : '$5.6M',
    exposure: '360° Waterfront · Private Rooftop Terrace',
    summary: isCrown
      ? 'Occupying the crowned apex of the tower, the Sky Penthouse pairs rich smoked walnut and honed travertine interiors with a wrap-around olive-lined bay terrace and horizon spa bath.'
      : 'An elevated L-shaped corner penthouse uniting double-aspect great room living, a dark marble chef’s kitchen, and an expansive bay-facing teak lounging deck.',
    cutawayType: 'sky-penthouse',
    rooms: [
      {
        id: 'great-room',
        label: 'Great Room',
        shortLabel: 'GREAT ROOM',
        eyebrow: `FLOOR ${floor} · ${isCrown ? 'SKY PENTHOUSE' : 'CORNER PENTHOUSE'}`,
        subtitle: 'Wrap-around teak terrace · Smoked walnut soffits · Bay horizon',
        renderUrl: '/renders/penthouse-great-room.jpg',
        pinPosition: [-0.68, 1.52, -0.95],
        zoomTarget: [-0.68, 0.8, -0.8],
      },
      {
        id: 'chefs-kitchen',
        label: "Chef's Kitchen",
        shortLabel: "CHEF'S KITCHEN",
        eyebrow: `FLOOR ${floor} · ${isCrown ? 'SKY PENTHOUSE' : 'CORNER PENTHOUSE'}`,
        subtitle: 'Backlit stone waterfall island · Fluted walnut cabinetry · Bronze bar',
        renderUrl: '/renders/living-kitchen.jpg',
        pinPosition: [1.74, 1.56, -1.36],
        zoomTarget: [1.74, 0.8, -1.2],
      },
      {
        id: 'primary-suite',
        label: 'Primary Suite',
        shortLabel: 'PRIMARY SUITE',
        eyebrow: `FLOOR ${floor} · ${isCrown ? 'SKY PENTHOUSE' : 'CORNER PENTHOUSE'}`,
        subtitle: 'Corner waterfront suite · Brass cove lighting · Linen drapery',
        renderUrl: '/renders/primary-bedroom.jpg',
        pinPosition: [-4.45, 1.56, -1.72],
        zoomTarget: [-4.35, 0.8, -1.5],
      },
      {
        id: 'spa-bath',
        label: 'Spa Bath',
        shortLabel: 'SPA BATH',
        eyebrow: `FLOOR ${floor} · ${isCrown ? 'SKY PENTHOUSE' : 'CORNER PENTHOUSE'}`,
        subtitle: 'Freestanding bay-view soaking tub · Olive terrace · Espresso oak vanity',
        renderUrl: '/renders/spa-bath.jpg',
        pinPosition: [4.72, 1.56, -2.65],
        zoomTarget: [4.55, 0.8, -2.2],
      },
    ],
  };
}

export const FLOOR_CATALOG: Record<number, FloorResidenceSpec> = (() => {
  const map: Record<number, FloorResidenceSpec> = {};
  for (let f = FLOOR_MIN; f <= FLOOR_MAX; f++) {
    map[f] = f >= 30 ? makeSkyPenthouse(f) : makeResidenceA(f);
  }
  return map;
})();

export function getFloorSpec(floor: number): FloorResidenceSpec {
  return FLOOR_CATALOG[floor] ?? FLOOR_CATALOG[19];
}

export const AMENITY_HIGHLIGHTS = [
  {
    code: '01',
    title: 'Bayfront Infinity Pool & Cabanas',
    detail: 'Heated zero-edge pool suspended over calm coastal waters with teak daybeds and private service.',
  },
  {
    code: '02',
    title: 'Double-Height Arrival Colonnade',
    detail: 'Warm travertine lobby gallery framed by mature palms, 24-hour valet, and private lift foyers.',
  },
  {
    code: '03',
    title: 'Wellness Spa & Thermal Suite',
    detail: 'Private vitality pools, eucalyptus steam rooms, cedar sauna, and bay-facing movement studio.',
  },
  {
    code: '04',
    title: 'Residents’ Salon & Wine Vault',
    detail: 'Twilight library lounge, chef’s tasting table, and climate-controlled private cellar lockers.',
  },
];
