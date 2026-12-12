"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Network, ShieldAlert, XCircle } from "lucide-react";
import { PIVOT_LABS } from "@/lib/curriculum";
import { useProgress } from "@/components/ProgressProvider";

type NodeTag = "unclassified" | "malicious" | "decoy";

const ALL_FAMILIES = Array.from(
  new Set(PIVOT_LABS.map((l) => l.expected_malware_family))
).sort();

export function PivotLabWorkbench() {
  const { progress, markPivotComplete } = useProgress();
  const [selectedId, setSelectedId] = useState<string>(PIVOT_LABS[0].id);
  const lab = useMemo(
    () => PIVOT_LABS.find((l) => l.id === selectedId) ?? PIVOT_LABS[0],
    [selectedId]
  );

  const [nodeTags, setNodeTags] = useState<Record<string, NodeTag>>({});
  const [activeNodeId, setActiveNodeId] = useState<string>(lab.seed_ioc_id);
  const [selectedFamily, setSelectedFamily] = useState<string>(ALL_FAMILIES[0]);
  const [result, setResult] = useState<{
    passed: boolean;
    score: number;
    feedback: string[];
  } | null>(null);

  const handleSelectLab = (id: string) => {
    const next = PIVOT_LABS.find((l) => l.id === id) ?? PIVOT_LABS[0];
    setSelectedId(id);
    setActiveNodeId(next.seed_ioc_id);
    setNodeTags({ [next.seed_ioc_id]: "malicious" });
    setSelectedFamily(ALL_FAMILIES[0]);
    setResult(null);
  };

  // Deterministic circular layout for SVG pivot graph
  const nodePositions = useMemo(() => {
    const cx = 270;
    const cy = 145;
    const rx = 195;
    const ry = 100;
    const map: Record<string, { x: number; y: number }> = {};
    lab.nodes.forEach((n, idx) => {
      if (n.id === lab.seed_ioc_id) {
        map[n.id] = { x: cx, y: cy };
      } else {
        const angle = ((idx - 1) / Math.max(1, lab.nodes.length - 1)) * Math.PI * 2 - Math.PI / 2;
        map[n.id] = {
          x: cx + Math.cos(angle) * rx,
          y: cy + Math.sin(angle) * ry,
        };
      }
    });
    return map;
  }, [lab]);

  const activeNode = lab.nodes.find((n) => n.id === activeNodeId) ?? lab.nodes[0];
  const currentTag = (id: string): NodeTag =>
    nodeTags[id] ?? (id === lab.seed_ioc_id ? "malicious" : "unclassified");

  const setTag = (id: string, tag: NodeTag) => {
    setNodeTags((prev) => ({ ...prev, [id]: tag }));
    setResult(null);
  };

  const handleSubmit = () => {
    const feedback: string[] = [];
    let correctNodes = 0;

    for (const n of lab.nodes) {
      const tag = currentTag(n.id);
      if (n.is_malicious && tag === "malicious") {
        correctNodes++;
      } else if (n.is_decoy && tag === "decoy") {
        correctNodes++;
      } else if (!n.is_malicious && !n.is_decoy && tag === "unclassified") {
        correctNodes++;
      } else {
        const expected = n.is_malicious
          ? "Malicious"
          : n.is_decoy
          ? "Benign Decoy"
          : "Neutral";
        feedback.push(
          `${n.value} (${n.label}): expected ${expected}${
            n.decoy_reason ? ` — ${n.decoy_reason}` : ""
          }`
        );
      }
    }

    const familyCorrect = selectedFamily === lab.expected_malware_family;
    if (!familyCorrect) {
      feedback.push(
        `Malware family mismatch: expected ${lab.expected_malware_family}.`
      );
    }

    const totalChecks = lab.nodes.length + 1;
    const score = Math.round(
      ((correctNodes + (familyCorrect ? 1 : 0)) / totalChecks) * 100
    );
    const passed = score === 100;
    setResult({ passed, score, feedback });
    if (passed) markPivotComplete(lab.id);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Pivot Lab Selector */}
      <aside className="lg:col-span-4 rounded-xl border border-borderSubtle bg-panel overflow-hidden">
        <div className="px-4 py-3 bg-panelAlt border-b border-borderSubtle text-xs font-mono uppercase text-slate-300">
          8 Infrastructure Pivot Labs
        </div>
        <div className="divide-y divide-borderSubtle">
          {PIVOT_LABS.map((item) => {
            const done = progress.completedPivotLabs.includes(item.id);
            const active = item.id === lab.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectLab(item.id)}
                className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-2 ${
                  active ? "bg-indigo-500/15" : "hover:bg-slate-800/40"
                }`}
              >
                <div>
                  <div className="text-[10px] font-mono text-indigo-300">
                    DAY {item.day} · {item.difficulty.toUpperCase()}
                  </div>
                  <div className="text-xs font-medium text-white mt-0.5">
                    {item.title}
                  </div>
                </div>
                {done && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Interactive Node Graph & Diamond Model Grading */}
      <section className="lg:col-span-8 space-y-4">
        <div className="rounded-xl border border-borderSubtle bg-panel p-5 space-y-4">
          <div>
            <div className="text-xs font-mono text-indigo-400 flex items-center gap-1.5">
              <Network className="w-4 h-4" />
              INFRASTRUCTURE PIVOTING & DECOY HYGIENE
            </div>
            <h2 className="text-lg font-semibold text-white mt-1">{lab.title}</h2>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">{lab.scenario}</p>
          </div>

          {/* Interactive SVG Graph */}
          <div className="rounded-xl bg-obsidian border border-borderSubtle p-3">
            <svg viewBox="0 0 540 290" className="w-full h-72">
              {lab.edges.map((e, i) => {
                const p1 = nodePositions[e.source];
                const p2 = nodePositions[e.target];
                if (!p1 || !p2) return null;
                const mx = (p1.x + p2.x) / 2;
                const my = (p1.y + p2.y) / 2;
                return (
                  <g key={i}>
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke="#334155"
                      strokeWidth="1.5"
                    />
                    <text
                      x={mx}
                      y={my - 4}
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="8"
                      fontFamily="monospace"
                    >
                      {e.relation}
                    </text>
                  </g>
                );
              })}

              {lab.nodes.map((n) => {
                const pos = nodePositions[n.id];
                const tag = currentTag(n.id);
                const selected = n.id === activeNode.id;
                const fill =
                  tag === "malicious"
                    ? "#4c0519"
                    : tag === "decoy"
                    ? "#064e3b"
                    : "#0f172a";
                const stroke = selected
                  ? "#22d3ee"
                  : tag === "malicious"
                  ? "#f43f5e"
                  : tag === "decoy"
                  ? "#10b981"
                  : "#475569";

                return (
                  <g
                    key={n.id}
                    onClick={() => setActiveNodeId(n.id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={pos.x - 66}
                      y={pos.y - 20}
                      width="132"
                      height="40"
                      rx="8"
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={selected ? 2.5 : 1.5}
                    />
                    <text
                      x={pos.x}
                      y={pos.y - 4}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="8"
                      fontFamily="monospace"
                    >
                      {n.type.toUpperCase()} {n.id === lab.seed_ioc_id ? "(SEED)" : ""}
                    </text>
                    <text
                      x={pos.x}
                      y={pos.y + 10}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {n.value.length > 20 ? `${n.value.slice(0, 18)}…` : n.value}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Active Node Inspector */}
          <div className="rounded-lg bg-obsidian border border-borderSubtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-mono text-cyan-400 uppercase">
                Selected Node · {activeNode.type}
              </div>
              <div className="text-sm font-mono font-semibold text-white">
                {activeNode.value}
              </div>
              <div className="text-xs text-slate-300">{activeNode.label}</div>
              {Object.keys(activeNode.metadata).length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-mono text-slate-400">
                  {Object.entries(activeNode.metadata).map(([k, v]) => (
                    <span key={k} className="px-1.5 py-0.5 rounded bg-slate-800">
                      {k}={v}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTag(activeNode.id, "malicious")}
                className={`px-3 py-1.5 rounded text-xs font-mono border ${
                  currentTag(activeNode.id) === "malicious"
                    ? "bg-rose-500/25 border-rose-400 text-rose-200"
                    : "bg-panel border-borderSubtle text-slate-300"
                }`}
              >
                Flag Malicious
              </button>
              <button
                type="button"
                onClick={() => setTag(activeNode.id, "decoy")}
                className={`px-3 py-1.5 rounded text-xs font-mono border ${
                  currentTag(activeNode.id) === "decoy"
                    ? "bg-emerald-500/25 border-emerald-400 text-emerald-200"
                    : "bg-panel border-borderSubtle text-slate-300"
                }`}
              >
                Flag Benign Decoy
              </button>
            </div>
          </div>

          {/* Family Attribution & Submit */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-borderSubtle">
            <div className="flex items-center gap-2">
              <label className="text-xs font-mono text-slate-400">
                Malware Family:
              </label>
              <select
                value={selectedFamily}
                onChange={(e) => setSelectedFamily(e.target.value)}
                className="bg-obsidian border border-borderSubtle rounded-md px-2.5 py-1.5 text-xs text-white"
              >
                {ALL_FAMILIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              className="px-4 py-2 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 text-indigo-200 text-xs font-mono font-semibold"
            >
              Grade Pivot & Diamond Model
            </button>
          </div>
        </div>

        {/* Grading Result */}
        {result && (
          <div
            className={`rounded-xl border p-5 space-y-3 ${
              result.passed
                ? "bg-emerald-950/20 border-emerald-500/40"
                : "bg-rose-950/20 border-rose-500/40"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {result.passed ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400" />
                )}
                <span className={result.passed ? "text-emerald-300" : "text-rose-300"}>
                  {result.passed
                    ? "100% VERIFIED PIVOT & CLEAN DECOY HYGIENE"
                    : `Score: ${result.score}% — Review misclassified nodes`}
                </span>
              </div>
            </div>

            {result.feedback.length > 0 && (
              <ul className="text-xs text-rose-200 space-y-1 font-mono">
                {result.feedback.map((f, i) => (
                  <li key={i}>• {f}</li>
                ))}
              </ul>
            )}

            <div className="rounded-lg bg-obsidian/70 border border-borderSubtle p-3 text-xs space-y-1.5">
              <div className="font-mono text-cyan-400 uppercase flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Ground-Truth Diamond Model
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-200">
                <div><span className="text-slate-400">Adversary:</span> {lab.diamond_model.adversary}</div>
                <div><span className="text-slate-400">Capability:</span> {lab.diamond_model.capability}</div>
                <div><span className="text-slate-400">Infrastructure:</span> {lab.diamond_model.infrastructure}</div>
                <div><span className="text-slate-400">Victim:</span> {lab.diamond_model.victim}</div>
              </div>
              <p className="text-slate-300 pt-1">{lab.explanation}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
