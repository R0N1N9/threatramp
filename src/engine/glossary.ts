/**
 * Glossary: short "man pages" for the terms ThreatRamp uses. Plain data, so lessons,
 * the workspace and the glossary page can all link to the same definitions.
 */
export interface GlossaryEntry {
  term: string;
  /** URL fragment, e.g. /glossary#ach */
  id: string;
  short: string;
  body: string;
  /** Ids of related entries. */
  see: string[];
}

export const GLOSSARY: GlossaryEntry[] = [
  {
    term: "ACH (Analysis of Competing Hypotheses)", id: "ach",
    short: "Rank hypotheses by the evidence that contradicts them.",
    body: "A structured technique from Richards Heuer. List every reasonable hypothesis and every item of evidence, rate each item against each hypothesis, and favour the hypothesis with the least inconsistent evidence. Consistent evidence is not scored because it usually fits several hypotheses.",
    see: ["diagnosticity", "kac", "sensitivity"],
  },
  {
    term: "Admiralty code", id: "admiralty",
    short: "Two-part grade: source reliability A-F, information credibility 1-6.",
    body: "A = completely reliable ... E = unreliable, F = reliability can't be judged. 1 = confirmed by other sources ... 5 = improbable, 6 = truth can't be judged. Grade the source and the information separately: a reliable source can pass on doubtful information.",
    see: ["source-evaluation"],
  },
  {
    term: "AiTM (adversary-in-the-middle)", id: "aitm",
    short: "A phishing proxy that relays the real sign-in page and steals the session.",
    body: "The victim signs in and approves MFA through the attacker's proxy, which captures the password and the session cookie. ATT&CK T1557. Push and SMS MFA don't stop it; phishing-resistant MFA (FIDO2, passkeys) and device-bound access policies do.",
    see: ["ttp"],
  },
  {
    term: "Attribution levels", id: "attribution-levels",
    short: "Activity, cluster, named group, brand, sponsor: each needs more evidence.",
    body: "Say which level you mean. Your logs usually prove the activity; a vendor designation (UNC, Storm-) groups activity; a named group is a long-tracked actor; a brand is what attackers call themselves; a sponsor is a state or person. Report brands as claims.",
    see: ["designation", "self-claim", "false-flag"],
  },
  {
    term: "BLUF", id: "bluf",
    short: "Bottom line up front: the answer is the first sentence.",
    body: "Lead with the judgment, its probability and confidence, then the facts it stands on, the gaps, and the decision you want. Write for the reader's decision, not your investigation's timeline.",
    see: ["estimative-language"],
  },
  {
    term: "Brier score", id: "brier",
    short: "(probability - outcome)². Lower is better; 0.25 is a coin flip.",
    body: "Scores a probability against what happened (1 true, 0 false). Saying 90% and being right scores 0.01; being wrong scores 0.81. Averaged over many judgments it measures calibration and sharpness together.",
    see: ["calibration"],
  },
  {
    term: "Calibration", id: "calibration",
    short: "Your 70% calls come true about 70% of the time.",
    body: "Group judgments by the probability you gave and compare with how often they came true. Overconfident analysts' high numbers come true less often than stated; underconfident analysts hedge things that were near-certain. Trainable with feedback.",
    see: ["brier", "confidence"],
  },
  {
    term: "Confidence", id: "confidence",
    short: "How solid your basis is, stated separately from probability.",
    body: "Low, moderate or high, with a one-line reason: source quality, corroboration, gaps. You can be highly confident something is unlikely. Never let confidence stand in for probability or the other way round.",
    see: ["estimative-language", "calibration"],
  },
  {
    term: "Designation (UNC, Storm-, etc.)", id: "designation",
    short: "A vendor's label for a cluster of activity, not a named group.",
    body: "Google's UNC (uncategorised) and Microsoft's Storm- names mark clusters the vendor hasn't merged into a named group. Use them exactly, cite who assigned them, and don't translate them into a famous name yourself.",
    see: ["attribution-levels"],
  },
  {
    term: "Diagnosticity", id: "diagnosticity",
    short: "Evidence that reads differently across hypotheses.",
    body: "Evidence consistent with every hypothesis can't help you choose, however alarming it is. Before collecting, ask what each hypothesis predicts you'd see; the places where predictions differ are where to look.",
    see: ["ach"],
  },
  {
    term: "Estimative language (ICD 203)", id: "estimative-language",
    short: "Fixed words for fixed probability ranges.",
    body: "Almost no chance (0-5%), very unlikely (5-20%), unlikely (20-45%), roughly even chance (45-55%), likely (55-80%), very likely (80-95%), almost certainly (95-100%). Avoid could, may, possibly and hedge stacks; they carry no agreed number.",
    see: ["confidence", "bluf"],
  },
  {
    term: "False flag", id: "false-flag",
    short: "Evidence planted to make you blame someone else.",
    body: "Language strings, timestamps, borrowed code or a stolen brand added to mislead. Cheap to plant, so cheap clues should never carry an attribution alone.",
    see: ["self-claim", "shared-tooling"],
  },
  {
    term: "IOC (indicator of compromise)", id: "ioc",
    short: "An observable such as a hash, domain, IP or sender address.",
    body: "Inputs, not findings. Check first and last seen, source and context before you use one, and store them defanged (hxxp, [.]) so nothing is clickable.",
    see: ["ttp", "stale-ioc"],
  },
  {
    term: "Key assumptions check", id: "kac",
    short: "List and grade what must be true for your judgment to hold.",
    body: "Write each assumption as a sentence, ask why you believe it and what would make it false, and grade it solid, caveated or unsupported. Unsupported assumptions become caveats or collection tasks.",
    see: ["ach"],
  },
  {
    term: "PIR (priority intelligence requirement)", id: "pir",
    short: "A question leadership needs answered, tied to a business risk.",
    body: "PIRs focus collection and analysis on decisions that matter. Good ones name the asset, the threat and a time frame, and can be answered with yes, no or a probability.",
    see: ["bluf"],
  },
  {
    term: "Self-claim", id: "self-claim",
    short: "What attackers say about themselves.",
    body: "Leak sites, Telegram posts and quotes to journalists are evidence of what the claimant wants believed. Report them as claims, attributed to the claimant, and keep them out of your own judgments unless corroborated.",
    see: ["attribution-levels", "false-flag"],
  },
  {
    term: "Sensitivity analysis", id: "sensitivity",
    short: "Which single item, if wrong, would change your answer?",
    body: "After ACH, remove each item in turn and see whether the leading hypothesis changes. Those items are what your conclusion hinges on; verify them first and mention them in your caveats.",
    see: ["ach"],
  },
  {
    term: "Shared tooling and infrastructure", id: "shared-tooling",
    short: "Kits, malware and networks used by many actors.",
    body: "Phishing kits are rented, malware is sold and Tor exits carry thousands of users. Matches on them are good for hunting and weak for naming an actor.",
    see: ["false-flag"],
  },
  {
    term: "Source evaluation", id: "source-evaluation",
    short: "Who is telling you this, how do they know, and what do they gain?",
    body: "Go to the primary report. Separate vendors' findings from journalists' summaries and from attackers' claims. Weigh access, track record and motive before content.",
    see: ["admiralty", "self-claim"],
  },
  {
    term: "Stale IOC", id: "stale-ioc",
    short: "An indicator outside the activity's time window.",
    body: "IPs and domains get reassigned. An indicator last seen years before a campaign probably isn't part of it, however it got into your feed.",
    see: ["ioc"],
  },
  {
    term: "TLP (Traffic Light Protocol)", id: "tlp",
    short: "Sharing rules: CLEAR, GREEN, AMBER, AMBER+STRICT, RED.",
    body: "AMBER+STRICT: recipient's organisation only. AMBER: also its clients who need to know. GREEN: the community. CLEAR: public. RED: named recipients only.",
    see: [],
  },
  {
    term: "TTP", id: "ttp",
    short: "Tactics, techniques and procedures: how an attacker operates.",
    body: "Behaviour is harder to change than indicators, so TTPs (mapped to MITRE ATT&CK IDs) make better detections and better attribution evidence than single IOCs.",
    see: ["ioc", "aitm"],
  },
];
