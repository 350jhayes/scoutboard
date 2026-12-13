/**
 * Synthetic scouting language for seeded reports. Each skill has a phrase used when it's
 * a strength and one used when it's a weakness, so generated reports read coherently:
 * the highest-graded skills become the strengths, the lowest the weaknesses.
 */
export const SKILL_PHRASES: Record<string, { strength: string; weakness: string }> = {
  // QB
  arm: {
    strength: "Drives the ball outside the numbers with easy velocity",
    weakness: "Deep ball dies late; needs to get more legs into throws",
  },
  accuracy: {
    strength: "Places the ball away from leverage at every level",
    weakness: "Ball placement drifts when he has to throw off platform",
  },
  processing: {
    strength: "Works through progressions on time and finds the open man",
    weakness: "Stares down his first read and is slow to the backside",
  },
  pocket: {
    strength: "Climbs the pocket calmly and keeps his eyes downfield",
    weakness: "Drops his eyes and bails early against interior pressure",
  },
  mobility: {
    strength: "Extends plays with his legs and is a threat on designed runs",
    weakness: "Limited escapability once the pocket breaks down",
  },
  // RB
  vision: {
    strength: "Patient behind blocks and sees the cutback early",
    weakness: "Bounces runs outside instead of taking what's there",
  },
  burst: {
    strength: "Hits the hole with explosive acceleration",
    weakness: "Lacks a second gear to finish long runs",
  },
  balance: {
    strength: "Runs through arm tackles and keeps his feet after contact",
    weakness: "Goes down on first contact too often",
  },
  receiving: {
    strength: "Natural hands and a real route tree out of the backfield",
    weakness: "Body-catches and offers little as a receiver",
  },
  protection: {
    strength: "Squares up blitzers and trusts his technique in protection",
    weakness: "Whiffs on blitz pickups and ducks his head into contact",
  },
  // Receivers
  routes: {
    strength: "Sells vertical stems and snaps off breaks without wasted steps",
    weakness: "Rounds off breaks and telegraphs routes",
  },
  hands: {
    strength: "Reliable hands who wins in contested situations",
    weakness: "Concentration drops on routine catches",
  },
  separation: {
    strength: "Creates easy separation against man and press",
    weakness: "Struggles to separate from physical press coverage",
  },
  yac: {
    strength: "Dangerous after the catch with run-after ability",
    weakness: "Goes down quickly after the catch",
  },
  blocking: {
    strength: "Willing, effective blocker who finishes",
    weakness: "Effort and technique as a blocker are inconsistent",
  },
  // OL
  passPro: {
    strength: "Patient hands and a smooth kick slide in pass protection",
    weakness: "Oversets and gets beaten inside by quick counters",
  },
  runBlock: {
    strength: "Generates movement at the point of attack in the run game",
    weakness: "Falls off blocks and doesn't sustain in the run game",
  },
  footwork: {
    strength: "Light, balanced feet that mirror speed",
    weakness: "Heavy feet; lunges when he's beaten",
  },
  anchor: {
    strength: "Sinks his hips and anchors against bull rushes",
    weakness: "Gets walked back into the quarterback by power",
  },
  awareness: {
    strength: "Picks up stunts and blitzes; smart communicator",
    weakness: "Late to pass off stunts and twists",
  },
  // DL
  getOff: {
    strength: "Explosive first step that wins before the tackle sets",
    weakness: "Late off the snap and gives up the initial advantage",
  },
  handUsage: {
    strength: "Violent, active hands with a plan and counters",
    weakness: "No plan as a rusher; hands are late and wide",
  },
  power: {
    strength: "Converts speed to power and collapses the pocket",
    weakness: "Lacks the power to win when the first move fails",
  },
  runDefense: {
    strength: "Sets a firm edge and holds the point against the run",
    weakness: "Gets washed out by down blocks against the run",
  },
  motor: {
    strength: "Relentless motor; makes plays in pursuit",
    weakness: "Motor runs hot and cold, especially late in games",
  },
  // LB
  instincts: {
    strength: "Diagnoses quickly and triggers downhill without hesitation",
    weakness: "Slow to read his keys and gets caught in the wash",
  },
  range: {
    strength: "Sideline-to-sideline range to run with backs and tight ends",
    weakness: "Lacks range to the perimeter",
  },
  tackling: {
    strength: "Sure, physical tackler who wraps up",
    weakness: "Ducks his head and misses tackles in space",
  },
  coverage: {
    strength: "Comfortable in zone drops and carries seams",
    weakness: "Stiff in coverage and loses tight ends",
  },
  shedding: {
    strength: "Takes on and sheds blockers with strong hands",
    weakness: "Gets engulfed by climbing linemen",
  },
  // DB
  man: {
    strength: "Mirrors receivers in man and stays in phase downfield",
    weakness: "Grabs when he's beaten in man coverage",
  },
  zone: {
    strength: "Reads the quarterback in zone and breaks on throws",
    weakness: "Eyes linger in the backfield in zone",
  },
  ballSkills: {
    strength: "Plays the ball in the air like a receiver",
    weakness: "Struggles to locate and finish on the ball",
  },
  speed: {
    strength: "Long speed to carry verticals and close",
    weakness: "Lacks recovery speed against vertical threats",
  },
  // NBA
  shooting: {
    strength: "Repeatable shooting stroke with range off the catch and the bounce",
    weakness: "Low release and inconsistent mechanics limit the jumper",
  },
  finishing: {
    strength: "Finishes through contact with touch around the rim",
    weakness: "Struggles to finish against length at the rim",
  },
  playmaking: {
    strength: "Tight handle and reads the floor as a passer",
    weakness: "Loose handle under pressure; turnover-prone",
  },
  perimeterD: {
    strength: "Slides with ball handlers and contests without fouling",
    weakness: "Gets beaten off the dribble at the point of attack",
  },
  rebounding: {
    strength: "Attacks the glass and finishes possessions",
    weakness: "Doesn't box out and gets pushed off rebounds",
  },
  iq: {
    strength: "Plays the right way: smart cuts, quick decisions, on-time help",
    weakness: "Late rotations and forced decisions",
  },
};

export const PROJECTION_SENTENCES = {
  elite: [
    "Day-one starter with the tools to become a cornerstone.",
    "Rare traits; worth building the board around.",
  ],
  starter: [
    "Projects as a quality starter within his first two seasons.",
    "Starter traits with room to grow in a good system.",
  ],
  rotation: [
    "Rotational contributor early with a path to more snaps.",
    "Solid depth piece who can carve out a role.",
  ],
  fringe: [
    "Developmental prospect who needs time and a clear role.",
    "Roster-bubble player; special teams or two-way value matters.",
  ],
  reach: [
    "Camp body unless the weaknesses clean up significantly.",
    "Hard to see a role without major development.",
  ],
} as const;

export const REJECTION_COMMENTS = [
  "Grades don't match the film from the last three games. Rewatch and recalibrate.",
  "Weaknesses section is too thin. Need specifics on how he handles pressure.",
  "Overall looks high against our cross-check. Justify it or bring it down.",
  "Please add a comparison and tighten the summary before resubmitting.",
  "Need more film from conference play before we can sign off on this.",
];

export const APPROVAL_COMMENTS = [
  "",
  "",
  "Agree with the grade.",
  "Matches our cross-check.",
  "Good detail on the weaknesses.",
];

export const COMPARISON_NOTES = [
  "Similar frame and play style.",
  "Same profile coming out, a little more polished.",
  "Wins the same way, with less top-end speed.",
  "Comparable athlete; this one has the better feel.",
];
