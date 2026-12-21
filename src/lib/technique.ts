import { FLOOR, L, dir, type Frame, type Pose, type Pt } from "./figure";

// Technique library: one entry per tested lift. Each has a looping animation (frames),
// coaching points grouped by phase (the phase highlights while that part animates),
// and the common faults to watch for.

export type Scene = "floor" | "bench" | "pullbar" | "line";
export type Technique = {
  slug: string;
  name: string;
  summary: string;
  scene: Scene;
  /** Extra scene detail: x of the start line, or the pull-up bar point. */
  sceneAt?: Pt;
  bar: "plate" | "trap" | "none";
  /** Draw the path the bar travels. */
  trail?: boolean;
  /** Dashed reference line over mid-foot for bar-over-midfoot lifts. */
  midfoot?: number;
  frames: Frame[];
  phases: { name: string; points: string[] }[];
  faults: string[];
  safety?: string;
};

const A: Pt = [150, 270];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const shoulderOf = (hip: Pt, torso: number) => add(hip, mul(dir(torso), L.torso));
/** Bar resting on the upper back (high-bar squat). */
const backBar = (hip: Pt, torso: number) => add(add(shoulderOf(hip, torso), mul(dir(torso - 90), 6)), mul(dir(torso), -3));
/** Bar resting on the front of the shoulders (front rack). */
const rack = (hip: Pt, torso: number) => add(add(shoulderOf(hip, torso), mul(dir(torso + 90), 8)), mul(dir(torso), 4));
/** Hands in the front rack sit just above the bar so the elbows point forward. */
const rackHand = (hip: Pt, torso: number) => add(add(shoulderOf(hip, torso), mul(dir(torso + 90), 3)), mul(dir(torso), 10));

const stand: Pose = { ankle: A, hip: [148, 176], torso: 0, hand: [151, 182], bar: null };

function backSquat(hip: Pt, torso: number, neck?: number): Pose {
  const b = backBar(hip, torso);
  return { ankle: A, hip, torso, neck, hand: add(b, [-2, 3]), elbow: 1, bar: b };
}
function frontRack(hip: Pt, torso: number, extra: Partial<Pose> = {}): Pose {
  return { ankle: A, hip, torso, hand: rackHand(hip, torso), elbow: 1, bar: rack(hip, torso), ...extra };
}

export const TECHNIQUES: Technique[] = [
  {
    slug: "back-squat",
    name: "Back Squat",
    summary: "The foundation for lower-body strength. Sit between your hips, keep your chest proud, and drive the floor away.",
    scene: "floor",
    bar: "plate",
    trail: true,
    midfoot: 156,
    frames: [
      { pose: backSquat([147, 176], 2), move: 700, hold: 900, phase: 0 },
      { pose: backSquat([116, 228], 44, 30), move: 1500, hold: 250, phase: 1 },
      { pose: backSquat([147, 176], 2), move: 1100, hold: 500, phase: 2 },
    ],
    phases: [
      {
        name: "Set up & brace",
        points: [
          "Bar sits on the meat of the upper back, not the neck",
          "Hands just outside the shoulders, elbows pulled down",
          "Feet about shoulder width, toes turned out slightly",
          "Big breath into the belly and lock the core before each rep",
        ],
      },
      {
        name: "Descend",
        points: [
          "Hips and knees bend at the same time",
          "Knees track out over the toes",
          "Chest up, back flat, eyes forward",
          "Hip crease goes to or below the top of the knee",
        ],
      },
      {
        name: "Drive up",
        points: [
          "Push the whole foot through the floor, heels stay down",
          "Hips and chest rise together",
          "Bar stays over the middle of the foot",
          "Breathe out at the top, then re-brace",
        ],
      },
    ],
    faults: ["Knees caving in", "Heels coming off the floor", "Hips shooting up first (a good-morning squat)", "Cutting depth short"],
    safety: "Set the safety bars just below the bottom position and squat inside the rack.",
  },
  {
    slug: "bench-press",
    name: "Bench Press",
    summary: "Upper-body pressing strength. Pin the shoulder blades, touch the lower chest, and press back toward the rack.",
    scene: "bench",
    bar: "plate",
    trail: true,
    frames: [
      { pose: bench([121, 136]), move: 700, hold: 900, phase: 0 },
      { pose: bench([133, 182]), move: 1500, hold: 300, phase: 1 },
      { pose: bench([121, 136]), move: 1000, hold: 500, phase: 2 },
    ],
    phases: [
      {
        name: "Set up",
        points: [
          "Eyes under the bar, feet flat on the floor",
          "Squeeze the shoulder blades back and down into the bench",
          "Grip a little wider than the shoulders, thumbs wrapped",
          "Wrists stacked straight over the elbows",
        ],
      },
      {
        name: "Lower",
        points: [
          "Control the bar down to the lower chest",
          "Elbows tucked about 45 degrees from the body, not flared",
          "Keep your butt on the bench and your upper back tight",
        ],
      },
      {
        name: "Press",
        points: [
          "Drive the feet into the floor",
          "Press up and slightly back toward the rack",
          "Finish with locked elbows over the shoulders",
        ],
      },
    ],
    faults: ["Bouncing the bar off the chest", "Butt lifting off the bench", "Elbows flared straight out", "Wrists bent back"],
    safety: "Always bench with a spotter and a full thumb-wrapped grip.",
  },
  {
    slug: "power-clean",
    name: "Power Clean",
    summary: "Explosive hip power. Push the floor away, stay over the bar, explode, and catch it fast on the shoulders.",
    scene: "floor",
    bar: "plate",
    trail: true,
    midfoot: 156,
    frames: [
      { pose: { ankle: A, hip: [112, 224], torso: 60, neck: 45, hand: [156, 255] }, move: 600, hold: 800, phase: 0 },
      { pose: { ankle: A, hip: [122, 196], torso: 52, neck: 40, hand: [156, 218] }, move: 800, phase: 1 },
      { pose: { ankle: A, hip: [138, 190], torso: 18, neck: 10, hand: [155, 192] }, move: 450, phase: 2 },
      { pose: { ankle: A, rise: 28, hip: [152, 170], torso: -6, neck: -6, hand: [158, 178] }, move: 220, phase: 2 },
      { pose: { ankle: A, hip: [140, 196], torso: 6, hand: [164, 128], elbow: 1 }, move: 220, phase: 3 },
      { pose: frontRack([130, 206], 14), move: 220, hold: 500, phase: 3 },
      { pose: frontRack([147, 176], 0), move: 700, hold: 700, phase: 3 },
      { pose: { ankle: A, hip: [112, 224], torso: 60, neck: 45, hand: [156, 255] }, move: 500, phase: -1, fade: true },
    ],
    phases: [
      {
        name: "Start position",
        points: [
          "Feet hip width, bar over the middle of the foot",
          "Grip just outside the legs, arms long and loose",
          "Shoulders slightly in front of the bar, back flat",
        ],
      },
      {
        name: "First pull",
        points: [
          "Push the floor away with the legs",
          "Keep the back angle the same until the bar passes the knees",
          "Bar stays close, brushing the shins and thighs",
        ],
      },
      {
        name: "Explode",
        points: [
          "Bar reaches the upper thigh with the chest over it",
          "Jump: drive through ankles, knees and hips together",
          "Shrug hard; arms stay long until the hips finish",
        ],
      },
      {
        name: "Catch",
        points: [
          "Pull yourself under and whip the elbows around fast",
          "Catch on the shoulders in a quarter squat, elbows high",
          "Land with flat feet, then stand tall",
        ],
      },
    ],
    faults: ["Bending the arms early", "Bar swinging away from the body", "Catching with low elbows", "Jumping forward instead of up"],
  },
  {
    slug: "deadlift",
    name: "Deadlift",
    summary: "Full-body pulling strength. Flat back, bar on the legs, push the floor away and stand tall.",
    scene: "floor",
    bar: "plate",
    trail: true,
    midfoot: 156,
    frames: [
      { pose: { ankle: A, hip: [112, 222], torso: 60, neck: 45, hand: [156, 255] }, move: 800, hold: 800, phase: 0 },
      { pose: { ankle: A, hip: [121, 194], torso: 50, neck: 38, hand: [156, 216] }, move: 1000, phase: 1 },
      { pose: { ankle: A, hip: [148, 176], torso: 0, hand: [155, 182] }, move: 800, hold: 700, phase: 2 },
      { pose: { ankle: A, hip: [121, 194], torso: 50, neck: 38, hand: [156, 216] }, move: 900, phase: 3 },
      { pose: { ankle: A, hip: [112, 222], torso: 60, neck: 45, hand: [156, 255] }, move: 800, phase: 3 },
    ],
    phases: [
      {
        name: "Set up",
        points: [
          "Bar over the middle of the foot, shins touching the bar",
          "Grip just outside the shins",
          "Chest up, back flat, squeeze the armpits down",
          "Pull the slack out of the bar before it leaves the floor",
        ],
      },
      { name: "Pull", points: ["Push the floor away", "Hips and shoulders rise together", "Drag the bar up the legs"] },
      { name: "Lock out", points: ["Stand tall and squeeze the glutes", "Shoulders over hips; do not lean back"] },
      { name: "Lower", points: ["Hips back first, bar slides down the thighs", "Bend the knees once the bar passes them", "Keep the back flat the whole way down"] },
    ],
    faults: ["Rounded back", "Bar drifting away from the legs", "Hips shooting up first", "Leaning back at the top"],
  },
  {
    slug: "trap-bar-deadlift",
    name: "Trap Bar Deadlift",
    summary: "A leg-friendly pull. Stand in the middle of the bar, sit a little lower, and drive straight up.",
    scene: "floor",
    bar: "trap",
    trail: true,
    frames: [
      { pose: { ankle: A, hip: [118, 216], torso: 45, neck: 35, hand: [152, 236], bar: [152, 255] }, move: 800, hold: 800, phase: 0 },
      { pose: { ankle: A, hip: [134, 196], torso: 26, neck: 20, hand: [152, 212], bar: [152, 231] }, move: 800, phase: 1 },
      { pose: { ankle: A, hip: [148, 176], torso: 0, hand: [151, 181], bar: [151, 200] }, move: 700, hold: 700, phase: 2 },
      { pose: { ankle: A, hip: [118, 216], torso: 45, neck: 35, hand: [152, 236], bar: [152, 255] }, move: 1400, phase: 3 },
    ],
    phases: [
      { name: "Set up", points: ["Step into the center of the bar", "Handles in line with the middle of the feet", "Hips a little lower and chest more upright than a straight-bar deadlift", "Brace before you pull"] },
      { name: "Drive", points: ["Push the floor away with the legs", "Keep the chest up and the arms long"] },
      { name: "Lock out", points: ["Stand tall, glutes tight", "Do not lean back or shrug"] },
      { name: "Lower", points: ["Sit hips back and down with control", "Set the bar down; do not drop it"] },
    ],
    faults: ["Rounding the back to reach the handles", "Standing off-center in the bar", "Knees caving in"],
  },
  {
    slug: "front-squat",
    name: "Front Squat",
    summary: "Upright squatting strength that carries over to the clean. Elbows high from start to finish.",
    scene: "floor",
    bar: "plate",
    trail: true,
    midfoot: 156,
    frames: [
      { pose: frontRack([147, 176], 0), move: 700, hold: 900, phase: 0 },
      { pose: frontRack([123, 230], 20, { neck: 10 }), move: 1500, hold: 250, phase: 1 },
      { pose: frontRack([147, 176], 0), move: 1100, hold: 500, phase: 2 },
    ],
    phases: [
      { name: "Front rack", points: ["Bar rests on the front of the shoulders, touching the throat", "Fingertips under the bar, elbows high", "Upper arms close to parallel with the floor"] },
      { name: "Descend", points: ["Stay tall; sit straight down between the heels", "Knees push forward and out", "Keep the elbows up"] },
      { name: "Drive up", points: ["Lead with the elbows out of the bottom", "Whole foot stays on the floor"] },
    ],
    faults: ["Elbows dropping and the bar rolling forward", "Chest collapsing", "Heels lifting"],
  },
  {
    slug: "hang-clean",
    name: "Hang Clean",
    summary: "The clean from the hip. Hinge to just above the knee, then explode and catch.",
    scene: "floor",
    bar: "plate",
    trail: true,
    midfoot: 156,
    frames: [
      { pose: { ankle: A, hip: [148, 176], torso: 0, hand: [154, 182] }, move: 600, hold: 800, phase: 0 },
      { pose: { ankle: A, hip: [127, 191], torso: 42, neck: 30, hand: [157, 208] }, move: 800, hold: 150, phase: 1 },
      { pose: { ankle: A, hip: [138, 190], torso: 18, neck: 10, hand: [155, 192] }, move: 350, phase: 2 },
      { pose: { ankle: A, rise: 28, hip: [152, 170], torso: -6, neck: -6, hand: [158, 178] }, move: 220, phase: 2 },
      { pose: { ankle: A, hip: [140, 196], torso: 6, hand: [164, 128], elbow: 1 }, move: 220, phase: 3 },
      { pose: frontRack([130, 206], 14), move: 220, hold: 500, phase: 3 },
      { pose: frontRack([147, 176], 0), move: 700, hold: 700, phase: 3 },
      { pose: { ankle: A, hip: [148, 176], torso: 0, hand: [154, 182] }, move: 500, phase: -1, fade: true },
    ],
    phases: [
      { name: "Start tall", points: ["Stand with the bar at the hips, arms long", "Feet hip width, grip just outside the legs"] },
      { name: "Hinge", points: ["Push the hips back, slight knee bend", "Bar slides down to just above the knees", "Shoulders over the bar, back flat"] },
      { name: "Explode", points: ["Drive ankles, knees and hips together", "Shrug and stay long through the arms"] },
      { name: "Catch", points: ["Pull under fast, elbows whip forward", "Catch in a quarter squat, elbows high", "Stand tall to finish"] },
    ],
    faults: ["Dipping the knees forward instead of hinging", "Pulling with the arms early", "Bar crashing on the shoulders"],
  },
  {
    slug: "push-press",
    name: "Push Press",
    summary: "Overhead power. A short, straight dip, a violent leg drive, then punch the bar to lockout.",
    scene: "floor",
    bar: "plate",
    trail: true,
    midfoot: 156,
    frames: [
      { pose: frontRack([147, 176], 0), move: 700, hold: 800, phase: 0 },
      { pose: frontRack([141, 192], 0), move: 500, hold: 60, phase: 1 },
      { pose: { ankle: A, rise: 22, hip: [149, 172], torso: 0, neck: -12, hand: [154, 102], elbow: -1 }, move: 260, phase: 2 },
      { pose: { ankle: A, hip: [147, 178], torso: 2, neck: 6, hand: [151, 58], elbow: -1 }, move: 400, hold: 800, phase: 2 },
      { pose: frontRack([147, 176], 0), move: 1000, phase: 3 },
    ],
    phases: [
      { name: "Front rack", points: ["Bar on the front of the shoulders, grip just outside them", "Feet hip width, core braced, glutes tight"] },
      { name: "Dip", points: ["Short dip: bend the knees a few inches", "Torso stays vertical, heels stay down", "Knees go forward, not hips back"] },
      { name: "Drive & press", points: ["Explode up through the legs", "Move the head back, press the bar straight up", "Finish with the bar over the mid-foot, biceps by the ears"] },
      { name: "Lower", points: ["Bring the bar back to the shoulders with control", "Soften the knees to absorb it"] },
    ],
    faults: ["Dipping too deep or leaning forward in the dip", "Pressing before the legs finish", "Arching the low back at lockout"],
  },
  {
    slug: "vertical-jump",
    name: "Vertical Jump",
    summary: "Measures lower-body power. Quick load, big arm swing, full extension, soft landing.",
    scene: "floor",
    bar: "none",
    frames: [
      { pose: stand, move: 600, hold: 700, phase: 0 },
      { pose: { ankle: A, hip: [124, 214], torso: 42, neck: 30, hand: [116, 206], bar: null }, move: 600, hold: 80, phase: 1 },
      { pose: { ankle: A, rise: 35, hip: [151, 168], torso: -2, hand: [154, 50], bar: null }, move: 260, phase: 2 },
      { pose: { ankle: [150, 228], rise: 35, hip: [151, 128], torso: -2, hand: [153, 9], hand2: [150, 120], bar: null }, move: 380, hold: 80, phase: 2 },
      { pose: { ankle: A, hip: [126, 212], torso: 36, neck: 20, hand: [184, 190], bar: null }, move: 420, hold: 600, phase: 3 },
      { pose: stand, move: 700, phase: 3 },
    ],
    phases: [
      { name: "Stand tall", points: ["Feet hip width under the vane or mat", "Reach and mark standing height first"] },
      { name: "Load", points: ["Quick dip: hips back, knees bent", "Swing the arms back hard", "Do not pause at the bottom"] },
      { name: "Explode & reach", points: ["Drive the arms up as the legs extend", "Full extension through ankles, knees and hips", "Reach as high as you can with one hand"] },
      { name: "Land soft", points: ["Land on the balls of the feet, then heels", "Knees over the toes, hips back"] },
    ],
    faults: ["Pausing at the bottom of the dip", "Stepping into the jump", "Landing stiff-legged"],
  },
  {
    slug: "broad-jump",
    name: "Broad Jump",
    summary: "Horizontal power. Swing, explode out at about 45 degrees, and stick the landing.",
    scene: "line",
    sceneAt: [93, FLOOR],
    bar: "none",
    frames: [
      { pose: { ankle: [75, 270], hip: [73, 176], torso: 0, hand: [76, 182], bar: null }, move: 500, hold: 700, phase: 0 },
      { pose: { ankle: [75, 270], hip: [50, 214], torso: 48, neck: 30, hand: [42, 200], bar: null }, move: 600, hold: 80, phase: 1 },
      { pose: { ankle: [75, 270], rise: 42, hip: [102, 186], torso: 42, hand: [150, 128], bar: null }, move: 260, phase: 2 },
      { pose: { ankle: [170, 228], hip: [140, 180], torso: 30, hand: [196, 160], knee: 1, bar: null }, move: 380, phase: 2 },
      { pose: { ankle: [220, 270], hip: [196, 214], torso: 40, neck: 25, hand: [250, 196], bar: null }, move: 320, hold: 900, phase: 3 },
      { pose: { ankle: [75, 270], hip: [73, 176], torso: 0, hand: [76, 182], bar: null }, move: 500, phase: -1, fade: true },
    ],
    phases: [
      { name: "Toes behind the line", points: ["Feet hip width, toes behind the start line", "Stand tall and relaxed"] },
      { name: "Swing & load", points: ["Arms swing back as the hips go back", "Load the hips like a vertical jump"] },
      { name: "Explode out", points: ["Throw the arms forward and jump out at about 45 degrees", "Full extension through the ankles, knees and hips", "Pull the knees up and reach the feet forward"] },
      { name: "Stick it", points: ["Land on both feet with hips back", "Hold the landing; no step or fall back", "Measured from the heel closest to the line"] },
    ],
    faults: ["Jumping too high or too flat", "Falling backward on the landing", "Stepping forward after landing"],
  },
  {
    slug: "forty-yard-dash",
    name: "40-Yard Dash",
    summary: "Acceleration and top speed. A loaded stance, powerful drive steps, and run through the finish.",
    scene: "line",
    sceneAt: [118, FLOOR],
    bar: "none",
    frames: [
      {
        pose: { ankle: [95, 270], ankle2: [52, 270], rise2: 35, hip: [80, 205], torso: 100, neck: 128, hand: [138, 270], hand2: [72, 210], elbow2: 1, knee2: 1, bar: null },
        move: 500,
        hold: 900,
        phase: 0,
      },
      {
        pose: { ankle: [100, 270], rise: 45, ankle2: [124, 236], hip: [114, 198], torso: 55, neck: 60, hand: [156, 182], hand2: [84, 214], elbow: 1, elbow2: 1, bar: null },
        move: 280,
        phase: 1,
      },
      {
        pose: { ankle: [178, 238], ankle2: [146, 270], rise2: 45, hip: [160, 192], torso: 45, neck: 50, hand: [132, 206], hand2: [205, 172], bar: null },
        move: 280,
        phase: 1,
      },
      {
        pose: { ankle: [204, 270], rise: 40, ankle2: [242, 232], hip: [222, 183], torso: 22, neck: 15, hand: [262, 156], hand2: [196, 202], bar: null },
        move: 300,
        hold: 300,
        phase: 2,
      },
      {
        pose: { ankle: [95, 270], ankle2: [52, 270], rise2: 35, hip: [80, 205], torso: 100, neck: 128, hand: [138, 270], hand2: [72, 210], elbow2: 1, knee2: 1, bar: null },
        move: 500,
        phase: -1,
        fade: true,
      },
    ],
    phases: [
      { name: "Three-point stance", points: ["Power foot forward, back knee beside the front foot", "Hand down just behind the line, hips slightly above the shoulders", "Weight loaded forward on the hand and front foot"] },
      { name: "Drive phase", points: ["Push hard out of the stance, stay low and lean", "Short, powerful steps for the first 10 yards", "Arms drive cheek to hip, elbows at 90 degrees"] },
      { name: "Top speed", points: ["Rise gradually to tall posture", "Knees up, feet land under the hips", "Run through the finish line; don't lean or slow early"] },
    ],
    faults: ["Standing straight up out of the start", "Overstriding", "Arms crossing the body", "Slowing down before the line"],
  },
  {
    slug: "pro-agility",
    name: "Pro Agility (5-10-5)",
    summary: "Change of direction. Start low, sprint, plant the outside foot, touch the line and push off.",
    scene: "line",
    sceneAt: [262, FLOOR],
    bar: "none",
    frames: [
      { pose: { ankle: [120, 270], ankle2: [96, 270], hip: [104, 206], torso: 32, neck: 20, hand: [140, 200], bar: null }, move: 500, hold: 900, phase: 0 },
      { pose: { ankle: [150, 270], rise: 40, ankle2: [176, 240], hip: [160, 198], torso: 48, neck: 50, hand: [204, 178], hand2: [128, 212], bar: null }, move: 360, phase: 1 },
      { pose: { ankle: [214, 270], ankle2: [182, 270], rise2: 30, hip: [196, 224], torso: 72, neck: 85, hand: [254, 276], hand2: [182, 236], bar: null }, move: 360, hold: 700, phase: 2 },
      { pose: { ankle: [120, 270], ankle2: [96, 270], hip: [104, 206], torso: 32, neck: 20, hand: [140, 200], bar: null }, move: 500, phase: -1, fade: true },
    ],
    phases: [
      { name: "Stance", points: ["Straddle the middle line in a low athletic stance", "Weight on the balls of the feet"] },
      { name: "Sprint 5", points: ["Push off and turn your hips to sprint 5 yards", "Stay low; don't stand up between lines"] },
      { name: "Plant, touch, push", points: ["Plant the outside foot with the shin angled in", "Touch the line with that same-side hand", "Drive back 10 yards, touch, then sprint 5 through the middle"] },
    ],
    faults: ["Standing up tall before the turn", "Rounding the turn instead of planting", "Missing the line touch"],
  },
  {
    slug: "pull-ups",
    name: "Pull-Ups",
    summary: "Upper-body pulling strength. Full hang to chin over the bar, no swinging.",
    scene: "pullbar",
    sceneAt: [150, 40],
    bar: "none",
    frames: [
      { pose: { ankle: [147, 251], hip: [148, 160], torso: 0, hand: [150, 40], bar: null }, move: 600, hold: 700, phase: 0 },
      { pose: { ankle: [147, 245], hip: [148, 154], torso: 0, hand: [150, 40], bar: null }, move: 300, phase: 1 },
      { pose: { ankle: [133, 196], knee: -1, hip: [135, 102], torso: 5, neck: -5, hand: [150, 40], elbow: 1, bar: null }, move: 900, hold: 400, phase: 1 },
      { pose: { ankle: [147, 251], hip: [148, 160], torso: 0, hand: [150, 40], bar: null }, move: 1200, phase: 2 },
    ],
    phases: [
      { name: "Dead hang", points: ["Overhand grip a little wider than the shoulders", "Arms fully straight at the start of every rep", "Legs still, core tight"] },
      { name: "Pull", points: ["Start by pulling the shoulder blades down", "Drive the elbows down toward the ribs", "Chin clears the bar"] },
      { name: "Lower", points: ["Lower all the way under control", "No kipping or swinging between reps"] },
    ],
    faults: ["Half reps without a full hang", "Kipping or swinging the legs", "Reaching the chin up instead of pulling the chest to the bar"],
  },
];

function bench(hand: Pt): Pose {
  return { ankle: [208, 270], knee: -1, hip: [176, 197], torso: -88, neck: -96, hand, elbow: 1, bar: hand };
}

export function getTechnique(slug: string) {
  return TECHNIQUES.find((t) => t.slug === slug) ?? null;
}
