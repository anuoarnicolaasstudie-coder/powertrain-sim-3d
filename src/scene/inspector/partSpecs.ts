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
  slotCount: number,
  tireDiamMm: number,
): Record<string, StaticPartSpec> {
  return {
    Crankshaft: p('8-Counterweight Flat-Plane Crankshaft', 'ICE Bottom End', 'Forged Micro-Alloy Steel · Ground Journals', `Stroke ${strokeMm.toFixed(0)} mm · 5 Main Bearings · 49 mm Crankpins`, 'ice-crank'),
    CrankMainCaps: p('Main Bearing Caps & Shells', 'ICE Bottom End', 'Nodular Iron Caps · Tri-Metal Bearings', '5 Mains · Ø 56 mm Journals', 'ice-crank'),
    Flywheel: p('Flywheel, Ring Gear & Diaphragm Clutch', 'ICE Driveline Interface', 'Nodular Iron · Pressed Steel Cover', 'Single-Plate Dry Clutch · Sprung Hub', 'ice-crank'),
    Piston: p('Forged Slipper Piston', 'ICE Reciprocating Assembly', 'Forged 4032 Aluminum · Moly Skirt', `Ø ${boreMm.toFixed(0)} mm Bore · 2 Compression + Oil Ring`, 'ice-crank'),
    ConRod: p('I-Beam Connecting Rod', 'ICE Reciprocating Assembly', 'Forged Steel · Bronze Small-End Bush', `${rodMm.toFixed(0)} mm C-to-C · Split Big End`, 'ice-crank'),
    IntakeCam: p('DOHC Intake Camshaft', 'ICE Valvetrain (0.5× Crank)', 'Chilled Cast Iron · Ground Lobes', `8 Lobes · ${valveLiftMm.toFixed(1)} mm Lift`, 'ice-valvetrain'),
    ExhaustCam: p('DOHC Exhaust Camshaft', 'ICE Valvetrain (0.5× Crank)', 'Chilled Cast Iron · Ground Lobes', `8 Lobes · ${valveLiftMm.toFixed(1)} mm Lift`, 'ice-valvetrain'),
    CamCaps: p('Camshaft Bearing Caps', '16V Pent-Roof Head', 'Machined Cast Aluminum', 'Line-Bored · 5 Journals per Cam', 'ice-valvetrain'),
    Valve: p('Poppet Valve & Bucket Tappet', '16V Pent-Roof Head', 'Austenitic Valve Steel · DLC Bucket', `${valveAngleDeg.toFixed(0)}° Inclined · ${valveLiftMm.toFixed(1)} mm Lift`, 'ice-valvetrain'),
    ValveSpring: p('Valve Spring', '16V Pent-Roof Head', 'Oil-Tempered Cr-Si Wire', 'Steel Retainer · Split Collets', 'ice-valvetrain'),
    Block: p('Open-Deck Cylinder Block', 'ICE Primary Structure', 'Die-Cast Aluminum · Iron Liners', `Ø ${boreMm.toFixed(0)} mm Bores · 96 mm Pitch`, 'ice-crank'),
    HeadGasket: p('Multi-Layer Steel Head Gasket', 'ICE Top End', 'Embossed Spring Steel (MLS)', 'Fire Rings · Coolant & Oil Passages', 'ice-crank'),
    CylinderHead: p('DOHC 16V Cylinder Head', 'ICE Top End', 'Gravity-Cast Aluminum', 'Pent-Roof Chambers · Cast Ports', 'ice-valvetrain'),
    ValveCover: p('Cam Cover', 'ICE Top End', 'Rosso Crinkle-Coated Aluminum', 'Central Coil Valley · Perimeter Bolts', 'ice-valvetrain'),
    OilFillerCap: p('Oil Filler Cap', 'ICE Lubrication', 'Glass-Filled Nylon', 'Quarter-Turn Bayonet', 'ice-valvetrain'),
    OilPan: p('Stepped Wet Sump', 'ICE Lubrication', 'Die-Cast Aluminum', 'Ribbed Casting · Magnetic Drain Plug', 'ice-crank'),
    IntakeManifold: p('Plenum & Runner Intake Manifold', 'ICE Induction (+Z)', 'Cast Aluminum', '4 Individual Runners · Common Plenum', 'ice-air'),
    IntakeSensors: p('MAP / IAT Sensor', 'ICE Air Metering', 'Glass-Filled Nylon Connector', 'Plenum-Mounted', 'ice-air'),
    ThrottlePlate: p('Drive-by-Wire Throttle Plate', 'ICE Air Metering', 'Brass Blade on Steel Shaft', '0–86° Butterfly', 'ice-air'),
    ExhaustHeader: p('4-into-1 Tubular Header', 'ICE Exhaust (-Z)', 'Heat-Tinted 304 Stainless Steel', 'TIG-Welded Primaries · O₂ Sensor', 'ice-exhaust'),
    TurboManifold: p('Cast Turbo Exhaust Manifold', 'ICE Exhaust (-Z)', 'High-Silicon Nodular Iron', '4 Ports to Single T-Flange', 'ice-exhaust'),
    FuelSystem: p('Fuel Rail & Port Injectors', 'ICE Fuel Injection', 'Aluminum Rail · Stainless Injectors', '4 Injectors · Sequential Firing', 'ice-air'),
    IgnitionCoils: p('Coil-on-Plug Ignition', 'ICE Ignition (1-3-4-2)', 'Epoxy-Potted Coil · Silicone Boot', '4 Individual Coils', 'ice-valvetrain'),
    SparkPlugs: p('Spark Plugs', 'ICE Ignition (1-3-4-2)', 'Alumina Insulator · Nickel Shell', 'M14 · Central in Chamber', 'ice-valvetrain'),
    TimingDrive: p('Cam Chain, Guides & Tensioner', 'ICE Cam Synchronization', 'Hardened Steel · Nylon Guides', '2:1 Crank-to-Cam Reduction', 'ice-valvetrain'),
    TimingCover: p('Front Timing Cover', 'ICE Cam Synchronization', 'Die-Cast Aluminum', 'Crank Seal · RTV Sealed', 'ice-valvetrain'),
    Accessories: p('Front Accessory Drive', 'ICE Auxiliary Drive', 'EPDM Poly-V Belt · Cast Housings', 'Alternator · Water Pump · A/C', 'ice-crank'),
    StarterMotorUnit: p('Starter Motor & Solenoid', 'ICE Auxiliary Drive', 'Steel Frame · Cast Nose Cone', 'Engages Flywheel Ring Gear', 'ice-crank'),
    OilFilter: p('Spin-On Oil Filter', 'ICE Lubrication', 'Painted Steel Canister', 'Full-Flow · Block-Mounted', 'ice-crank'),
    OilDipstick: p('Oil Dipstick & Tube', 'ICE Lubrication', 'Steel Tube · Yellow Pull Handle', 'Reads the Wet Sump', 'ice-crank'),
    EvMotor: p('Liquid-Cooled Motor Housing', 'EV Traction Drive', 'Die-Cast Aluminum', 'Spiral Jacket Sleeve · Gearbox Flange', 'ev-stator'),
    StatorCore: p(`${slotCount}-Slot Laminated Stator Core`, 'EV Electromagnetic Stator', 'Non-Oriented Silicon-Steel Stack', `${poleCount}-Pole · OD ${statorOdMm.toFixed(0)} mm`, 'ev-stator'),
    CopperHairpins: p('Distributed Hairpin Winding', 'EV 3-Phase Stator', 'Enamelled Rectangular Copper', '8 Conductors per Slot · Laser-Welded', 'ev-stator'),
    Rotor: p('Step-Skewed IPMSM Rotor', 'EV Rotating Assembly', 'Silicon-Steel Laminations', `OD ${rotorOdMm.toFixed(1)} mm · ${poleCount}-Pole Double-V`, 'ev-rotor'),
    RotorMagnets: p('Double-V Interior Magnets', 'EV Permanent Magnet Array', 'Sintered NdFeB', `${poleCount} Poles · Buried in Flux Barriers`, 'ev-rotor'),
    ResolverStator: p('Shaft Position Resolver', 'EV Rotor Position Sensing', 'Wound Laminated Ring', 'Variable-Reluctance · Non-Drive End', 'ev-stator'),
    InverterCover: p('Inverter Cover', 'EV Power Electronics', 'Die-Cast Aluminum EMI Shield', 'Gasketed · Ribbed Lid', 'ev-inverter'),
    InverterInternals: p('800V SiC Inverter Stage', 'EV Power Electronics', 'SiC Half-Bridges · Cu Busbars', '3 Modules · Film DC-Link Capacitor', 'ev-inverter'),
    HvCables: p('High-Voltage DC Cables', 'EV 800V Harness', 'Safety-Orange Shielded Cable', 'HV+ / HV- to Battery Terminals', 'ev-inverter'),
    GearboxHousing: p('Ribbed Split Transmission Case', '6-Speed Manual / Reduction', 'Bead-Blasted Cast Aluminum', 'Bellhousing · Ribbed Case · Tailshaft', 'gearbox'),
    InputShaft: p('Transmission Input Shaft', 'Gearbox Stage 1', 'Carburized Steel · Ground Teeth', 'Splined Clutch Hub · Helical Pinion', 'gearbox'),
    CounterShaft: p('6-Speed Countershaft (Layshaft)', 'Gearbox Constant-Mesh', 'Carburized Steel · Ground Teeth', '6 Constant-Mesh Helical Gears', 'gearbox'),
    OutputShaft: p('Coaxial Output Mainshaft', 'Gearbox Stage 2', 'Carburized Steel · Ground Teeth', '6 Free-Running Helical Gears G1–G6', 'gearbox'),
    Synchro: p('Synchronizer Hub & Sleeve', 'Gearbox Engagement', 'Hardened Steel · Brass Blocker Rings', 'Dog-Clutch Sleeve Slides onto Gear', 'gearbox'),
    ShiftFork: p('Selector Shift Fork', 'Gearbox Linkage', 'Cast Steel · Low-Friction Pads', 'Rail-Guided Axial Slide', 'gearbox'),
    ShiftActuator: p('Electro-Hydraulic Shift Actuator', 'Gearbox Linkage', 'Die-Cast Aluminum · Solenoid Valves', 'Drives the Selector Rails', 'gearbox'),
    Driveshaft: p('Tubular Cardan Driveshaft', 'Central Driveline', 'Welded Steel Tube · Forged Yokes', 'Needle-Bearing U-Joints', 'gearbox'),
    DiffHousing: p('Finned Rear Differential Case', 'Rear Final Drive', 'Die-Cast Aluminum', 'Bolted Rear Cover · Cooling Ribs', 'diff'),
    DiffPinion: p('Bevel Drive Pinion', 'Rear Final Drive', 'Carburized 8620 Gear Steel', '10 Teeth · Tapered Roller Bearings', 'diff'),
    DiffRingCarrier: p('Ring Gear & Differential Carrier', 'Rear Final Drive', 'Carburized Gear Steel · Nodular Iron', '41 Teeth · 4.10:1 Final Drive', 'diff'),
    Wheel: p('10-Spoke Forged Motorsport Rim', 'Rear Axle Assembly', 'CNC Forged 6061-T6 Billet', '18" Concave · 5-Lug Center Bore', 'wheel'),
    WheelTire: p('225/45R18 Track Radial Tire', 'Dyno Roller Interface', 'Matte Vulcanized Track Compound', `Ø ${tireDiamMm.toFixed(0)} mm · Twin-Roller Cradle`, 'wheel'),
    BrakeRotor: p('2-Piece Floating Drilled Rotor', 'Braking System', 'Cast Iron Disc / Anodized Hat', 'Cross-Drilled & Slotted · Brass Bobbins', 'brake'),
    Caliper: p('6-Piston Brembo Monobloc Caliper', 'Braking System', 'Rosso Corsa Gloss Aluminum', 'Bridged Spine · 6 Opposed Pistons', 'brake'),
    Upright: p('Forged Hub Knuckle Upright', 'Rear Suspension Hub', 'Bead-Blasted Cast Aluminum', 'Wheel Bearing & Caliper Mount', 'wheel'),
    TurboHousing: p('Turbocharger Volute & Wastegate', 'ICE Forced Induction (-Z)', 'Nodular Iron Turbine · Cast Al Compressor', 'Water-Cooled Center · Wastegate', 'ice-turbo'),
    TurboWheel: p('Turbine, Shaft & Compressor Wheel', 'ICE Forced Induction', 'Inconel 713 Turbine · Al Compressor', '0–170,000 RPM · Floating Journals', 'ice-turbo'),
    ChassisSubframe: p('Extruded Aluminum Spaceframe', 'Rolling Chassis Architecture', 'Bead-Blasted 6061-T6 Extrusion', 'Front/Rear Subframe Rails & Shock Towers', 'chassis'),
    ChassisMonocoque: p('Carbon-Fiber Monocoque Tub', 'Rolling Chassis Shell', '2x2 Twill Carbon Fiber Composite', 'Structural Floor Pan & Sill Rockers', 'chassis'),
    RearSusp: p('Forged Rear Double-Wishbone', 'Rear Axle Kinematics', 'Bead-Blasted Forged Aluminum', 'Upper/Lower A-Arms + Anti-Roll Bar', 'suspension'),
    Coilover: p('Motorsport Coilover Damper', 'Rear Suspension Spring/Damper', 'CNC Aluminum Body / Rosso Spring', 'Live Squat & Dive Travel Compression', 'suspension'),
    IceCoolingExhaust: p('Crossflow Radiator & Titanium Exhaust', 'ICE Cooling & Rear Exhaust', 'Brazed Aluminum Core / Titanium Pipes', 'Front Intercooler + Twin Rear Mufflers', 'ice-exhaust'),
    EvBatteryPack: p('800V Skateboard Battery Pack', 'EV Underfloor Energy Storage', 'Extruded Al Crash Rails / HV Busbars', 'Structural Cell Modules + Cooling Plate', 'ev-battery'),
    FrontAxleSteering: p('Front Wishbones, Rack & 225/45R18', 'Front Axle & Steering', 'Forged Aluminum / Matte Track Rubber', 'Double-Wishbone + Steering Tie Rods', 'chassis'),
  };
}
