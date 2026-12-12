/**
 * A small, curated MITRE ATT&CK (Enterprise) list for draft autofill.
 *
 * Naming the technique precisely ("T1557 Adversary-in-the-Middle") is how a finding
 * becomes something a detection engineer can act on. This list covers techniques that
 * come up in the scenarios; it is not the full matrix.
 */
export interface AttackTechnique {
  id: string;
  name: string;
  tactic: string;
}

export const ATTACK_TECHNIQUES: readonly AttackTechnique[] = [
  { id: "T1566", name: "Phishing", tactic: "Initial Access" },
  { id: "T1566.001", name: "Phishing: Spearphishing Attachment", tactic: "Initial Access" },
  { id: "T1566.002", name: "Phishing: Spearphishing Link", tactic: "Initial Access" },
  { id: "T1566.004", name: "Phishing: Spearphishing Voice", tactic: "Initial Access" },
  { id: "T1078", name: "Valid Accounts", tactic: "Initial Access" },
  { id: "T1078.004", name: "Valid Accounts: Cloud Accounts", tactic: "Initial Access" },
  { id: "T1190", name: "Exploit Public-Facing Application", tactic: "Initial Access" },
  { id: "T1133", name: "External Remote Services", tactic: "Initial Access" },
  { id: "T1199", name: "Trusted Relationship", tactic: "Initial Access" },
  { id: "T1195.002", name: "Supply Chain Compromise: Compromise Software Supply Chain", tactic: "Initial Access" },
  { id: "T1204.001", name: "User Execution: Malicious Link", tactic: "Execution" },
  { id: "T1204.002", name: "User Execution: Malicious File", tactic: "Execution" },
  { id: "T1059.001", name: "Command and Scripting Interpreter: PowerShell", tactic: "Execution" },
  { id: "T1557", name: "Adversary-in-the-Middle", tactic: "Credential Access" },
  { id: "T1539", name: "Steal Web Session Cookie", tactic: "Credential Access" },
  { id: "T1111", name: "Multi-Factor Authentication Interception", tactic: "Credential Access" },
  { id: "T1621", name: "Multi-Factor Authentication Request Generation", tactic: "Credential Access" },
  { id: "T1110", name: "Brute Force", tactic: "Credential Access" },
  { id: "T1110.003", name: "Brute Force: Password Spraying", tactic: "Credential Access" },
  { id: "T1555", name: "Credentials from Password Stores", tactic: "Credential Access" },
  { id: "T1550.004", name: "Use Alternate Authentication Material: Web Session Cookie", tactic: "Defense Evasion" },
  { id: "T1098.005", name: "Account Manipulation: Device Registration", tactic: "Persistence" },
  { id: "T1114.002", name: "Email Collection: Remote Email Collection", tactic: "Collection" },
  { id: "T1114.003", name: "Email Collection: Email Forwarding Rule", tactic: "Collection" },
  { id: "T1564.008", name: "Hide Artifacts: Email Hiding Rules", tactic: "Defense Evasion" },
  { id: "T1583.001", name: "Acquire Infrastructure: Domains", tactic: "Resource Development" },
  { id: "T1585.002", name: "Establish Accounts: Email Accounts", tactic: "Resource Development" },
  { id: "T1588.002", name: "Obtain Capabilities: Tool", tactic: "Resource Development" },
  { id: "T1608.005", name: "Stage Capabilities: Link Target", tactic: "Resource Development" },
  { id: "T1486", name: "Data Encrypted for Impact", tactic: "Impact" },
  { id: "T1657", name: "Financial Theft", tactic: "Impact" },
  { id: "T1567", name: "Exfiltration Over Web Service", tactic: "Exfiltration" },
  { id: "T1041", name: "Exfiltration Over C2 Channel", tactic: "Exfiltration" },
  { id: "T1071.001", name: "Application Layer Protocol: Web Protocols", tactic: "Command and Control" },
  { id: "T1219", name: "Remote Access Tools", tactic: "Command and Control" },
] as const;

export function searchTechniques(query: string, limit = 8): AttackTechnique[] {
  const q = query.trim().toLowerCase();
  if (!q) return ATTACK_TECHNIQUES.slice(0, limit);
  return ATTACK_TECHNIQUES.filter(
    (t) => t.id.toLowerCase().startsWith(q) || t.name.toLowerCase().includes(q) || t.tactic.toLowerCase().includes(q),
  ).slice(0, limit);
}
