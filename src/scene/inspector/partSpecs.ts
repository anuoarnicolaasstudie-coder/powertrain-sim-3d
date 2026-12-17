export type PartKind =
  | 'ice-crank'
  | 'ice-valvetrain'
  | 'ice-exhaust'
  | 'ice-air'
  | 'ice-turbo'
  | 'ev-rotor'
  | 'ev-stator'
  | 'ev-inverter'
  | 'ev-battery'
  | 'gearbox'
  | 'diff'
  | 'wheel'
  | 'brake'
  | 'chassis'
  | 'suspension';

export interface StaticPartSpec {
  title: string;
  subsystem: string;
  material: string;
  dimension: string;
  kind: PartKind;
}

const p = (
  title: string,
  subsystem: string,
  material: string,
  dimension: string,
  kind: PartKind,
): StaticPartSpec => ({ title, subsystem, material, dimension, kind });

export function buildStaticPartSpecs(
  boreMm: number,
  strokeMm: number,
  rodMm: number,
  valveAngleDeg: number,
  valveLiftMm: number,
  statorOdMm: number,
  rotorOdMm: number,
  poleCount: number,
  tireDiamMm: number,
): Record<string, StaticPartSpec> {
  return {
    Crankshaft: p('Counterweighted Crankshaft', 'ICE Bottom End', 'Forged 4340 Billet Steel', `Stroke ${strokeMm.toFixed(0)} mm · 180° Flat-Plane`, 'ice-crank'),
    Flywheel: p('Toothed Flywheel & Clutch', 'ICE Driveline Interface', 'Chromoly Steel / Rosso Cover', 'Ø 280 mm Ring Gear · Multi-Plate', 'ice-crank'),
    Piston: p('Forged Slipper Piston', 'ICE Reciprocating Assembly', 'CNC Forged 4032 Aluminum', `Ø ${boreMm.toFixed(0)} mm Bore · 3-Ring Pack`, 'ice-crank'),
    ConRod: p('H-Beam Connecting Rod', 'ICE Reciprocating Assembly', 'Forged 4340 Gunmetal Steel', `${rodMm.toFixed(0)} mm C-to-C · ARP Bolts`, 'ice-crank'),
    IntakeCam: p('DOHC Intake Camshaft', 'ICE Valvetrain (0.5× Crank)', 'Chilled Cast Billet Steel', `8 Lobes · ${valveLiftMm.toFixed(1)} mm Lift`, 'ice-valvetrain'),
    ExhaustCam: p('DOHC Exhaust Camshaft', 'ICE Valvetrain (0.5× Crank)', 'Chilled Cast Billet Steel', `8 Lobes · ${valveLiftMm.toFixed(1)} mm Lift`, 'ice-valvetrain'),
    Valve: p('Sodium-Cooled Poppet Valve', '16V Pent-Roof Head', 'Nimonic / Titanium Alloy', `${valveAngleDeg.toFixed(0)}° Inclined · Helical Spring`, 'ice-valvetrain'),
    Block: p('Ribbed Cylinder Block', 'ICE Primary Structure', 'Bead-Blasted Cast Aluminum', '4-Cyl Inline · Open-Deck Liners', 'ice-crank'),
    CylinderHead: p('DOHC 16V Cylinder Head', 'ICE Top End', 'Bead-Blasted Cast Aluminum', 'Pent-Roof Chambers · Cam Bridges', 'ice-valvetrain'),
    ValveCover: p('Rosso Corsa Cam Cover', 'ICE Top End', 'Rosso Corsa Crinkle Aluminum', 'Recessed Coil Valley · Billet Cap', 'ice-valvetrain'),
    OilPan: p('Finned Baffled Sump', 'ICE Lubrication', 'Cast Aluminum / Gunmetal Coat', 'Deep Sump · Brass Drain Boss', 'ice-crank'),
    IntakeManifold: p('Velocity-Stack Intake Plenum', 'ICE Induction (+Z)', 'Cast Aluminum · 4 Swan Runners', '4-Runner Equal-Length Plenum', 'ice-air'),
    ThrottlePlate: p('Drive-by-Wire Throttle Body', 'ICE Air Metering', 'CNC Billet & Warm Brass Blade', 'Ø 64 mm Bore · 0–86° Butterfly', 'ice-air'),
    ExhaustHeader: p('4-into-1 Equal-Length Header', 'ICE Exhaust (-Z)', 'Heat-Tinted Titanium Alloy', '4-1 Swept Collector + O₂ Bung', 'ice-exhaust'),
    FuelSystem: p('High-Pressure Fuel Rail', 'ICE Fuel Injection', 'Anodized Aluminum & Composite', '4 Port/DI Injectors · Common Rail', 'ice-air'),
    IgnitionCoils: p('Coil-on-Plug Ignition Rail', 'ICE Ignition (1-3-4-2)', 'Rosso Dielectric Boot & Loom', '4 Individual COP Packs', 'ice-valvetrain'),
    TimingDrive: p('Toothed Timing Belt Drive', 'ICE Cam Synchronization', 'EPDM Ribbed Belt & Billet Gears', '2:1 Crank-to-Cam Reduction', 'ice-valvetrain'),
    Accessories: p('Front Accessory Serpentine Drive', 'ICE Auxiliary Drive', 'Billet Damper, Alternator & Pump', 'Harmonic Balancer + Belt', 'ice-crank'),
    EvMotor: p('Liquid-Cooled Motor Housing', 'EV Traction Drive', 'Bead-Blasted Cast Aluminum', `Stator OD ${statorOdMm.toFixed(0)} mm · Finned Jacket`, 'ev-stator'),
    StatorCore: p('36-Slot Laminated Stator Core', 'EV Electromagnetic Stator', 'M19 Dark Silicon-Steel Stack', `${poleCount}-Pole · OD ${statorOdMm.toFixed(0)} mm`, 'ev-stator'),
    CopperHairpins: p('Interwoven Copper Hairpin Windings', 'EV 3-Phase Stator', 'Brushed Electrolytic Copper', '3-Phase Crown End-Turns + Bus Rings', 'ev-stator'),
    Rotor: p('Stepped Skew IPMSM Rotor Core', 'EV Rotating Assembly', 'M19 Silicon-Steel Laminations', `OD ${rotorOdMm.toFixed(0)} mm · ${poleCount}-Pole Dual-V`, 'ev-rotor'),
    RotorMagnets: p('Dual-V Inlaid NdFeB Magnets', 'EV Permanent Magnet Array', 'Nickel-Plated Rare-Earth NdFeB', `${poleCount} Poles · Dual-V Flux Barriers`, 'ev-rotor'),
    InverterCover: p('800V SiC Inverter Enclosure', 'EV Power Electronics', 'Cast Aluminum EMI Shield', 'Sealed Top-Mount Power Stage', 'ev-inverter'),
    InverterInternals: p('800V SiC Power Stack & Gate PCB', 'EV Power Electronics', 'SiC MOSFETs / Cu Busbars / FR-4 PCB', 'Pin-Fin Coldplate + Film Caps', 'ev-inverter'),
    HvCables: p('High-Voltage DC/Phase Bus', 'EV 800V Harness', 'Safety-Orange XLPE HV Jacket', 'Shielded Twin-Core + Hex Glands', 'ev-inverter'),
    GearboxHousing: p('Ribbed Split Transmission Case', '6-Speed Manual / Reduction', 'Bead-Blasted Cast Aluminum', 'Bellhousing + Flanged Tailshaft', 'gearbox'),
    InputShaft: p('Transmission Input Shaft', 'Gearbox Stage 1', 'CNC Billet / Carburized Steel', 'Splined Flywheel Hub + Pinion', 'gearbox'),
    CounterShaft: p('6-Speed Countershaft (Layshaft)', 'Gearbox Constant-Mesh', 'Forged Steel + Carburized Gears', '6 Stepped Constant-Mesh Gears', 'gearbox'),
    OutputShaft: p('Coaxial Output Mainshaft', 'Gearbox Stage 2', 'CNC Billet / Carburized Gears', '6 Helical/Spur Ratios G1–G6', 'gearbox'),
    Synchro: p('Triple-Cone Brass Synchronizer', 'Gearbox Engagement', 'Warm Synchro Brass & Dog Sleeve', 'Axial Slide Engagement Sleeve', 'gearbox'),
    ShiftFork: p('Selector Shift Fork', 'Gearbox Linkage', 'Rosso Crinkle Cast Steel', 'Rail-Guided Axial Actuator', 'gearbox'),
    Driveshaft: p('Tubular Cardan Driveshaft', 'Central Driveline', 'Forged Gunmetal Steel Tube', 'Twin Cardan U-Joint Yokes', 'gearbox'),
    DiffHousing: p('Finned Rear Differential Case', 'Rear Final Drive', 'Bead-Blasted Cast Aluminum', 'Bolted Rear Cover + Cooling Fins', 'diff'),
    DiffPinion: p('Hypoid / Bevel Drive Pinion', 'Rear Final Drive', 'Carburized 8620 Gear Steel', 'Input Companion Flange Mesh', 'diff'),
    DiffRingCarrier: p('Bevel Ring Gear & Spider Cage', 'Rear Differential Carrier', 'Carburized Gear Steel', 'Final Drive Reduction Carrier', 'diff'),
    Wheel: p('10-Spoke Forged Motorsport Rim', 'Rear Axle Assembly', 'CNC Forged 6061-T6 Billet', '18" Concave · 5-Lug Center Bore', 'wheel'),
    WheelTire: p('225/45R18 Track Radial Tire', 'Dyno Roller Interface', 'Matte Vulcanized Track Compound', `Ø ${tireDiamMm.toFixed(0)} mm · Twin-Roller Cradle`, 'wheel'),
    BrakeRotor: p('2-Piece Floating Drilled Rotor', 'Braking System', 'Cast Iron Disc / Anodized Hat', 'Cross-Drilled & Slotted · Brass Bobbins', 'brake'),
    Caliper: p('6-Piston Brembo Monobloc Caliper', 'Braking System', 'Rosso Corsa Gloss Aluminum', 'Bridged Spine · 6 Opposed Pistons', 'brake'),
    Upright: p('Forged Hub Knuckle Upright', 'Rear Suspension Hub', 'Bead-Blasted Cast Aluminum', 'Wheel Bearing & Caliper Mount', 'wheel'),
    TurboHousing: p('Turbocharger Volute & Wastegate', 'ICE Forced Induction (-Z)', 'Cast Inconel Turbine / Billet Compressor', 'Pneumatic Wastegate + Charge Elbow', 'ice-turbo'),
    TurboWheel: p('Dual-Impeller Turbo Rotor Shaft', 'ICE Forced Induction', 'Mirror-Turned Inconel & Billet Impeller', '0–170,000 RPM · Floating Journal', 'ice-turbo'),
    ChassisSubframe: p('Extruded Aluminum Spaceframe', 'Rolling Chassis Architecture', 'Bead-Blasted 6061-T6 Extrusion', 'Front/Rear Subframe Rails & Shock Towers', 'chassis'),
    ChassisMonocoque: p('Carbon-Fiber Monocoque Tub', 'Rolling Chassis Shell', '2x2 Twill Carbon Fiber Composite', 'Structural Floor Pan & Sill Rockers', 'chassis'),
    RearSusp: p('Forged Rear Double-Wishbone', 'Rear Axle Kinematics', 'Bead-Blasted Forged Aluminum', 'Upper/Lower A-Arms + Anti-Roll Bar', 'suspension'),
    Coilover: p('Motorsport Coilover Damper', 'Rear Suspension Spring/Damper', 'CNC Aluminum Body / Rosso Spring', 'Live Squat & Dive Travel Compression', 'suspension'),
    IceCoolingExhaust: p('Crossflow Radiator & Titanium Exhaust', 'ICE Cooling & Rear Exhaust', 'Brazed Aluminum Core / Titanium Pipes', 'Front Intercooler + Twin Rear Mufflers', 'ice-exhaust'),
    EvBatteryPack: p('800V Skateboard Battery Pack', 'EV Underfloor Energy Storage', 'Extruded Al Crash Rails / HV Busbars', 'Structural Cell Modules + Cooling Plate', 'ev-battery'),
    FrontAxleSteering: p('Front Wishbones, Rack & 225/45R18', 'Front Axle & Steering', 'Forged Aluminum / Matte Track Rubber', 'Double-Wishbone + Steering Tie Rods', 'chassis'),
  };
}
