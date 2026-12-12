"use client";

import { useEffect, useMemo, useState } from "react";
import { useProgress } from "@/components/ProgressProvider";
import { Origin, Prose } from "@/components/ui";
import { PIVOT_LABS } from "@/lib/curriculum";
import type { PivotNode } from "@/lib/types";
import { LabList } from "./LabList";

type Verdict = "malicious" | "benign";

const FAMILIES = [...new Set(PIVOT_LABS.map((l) => l.expected_malware_family))].sort();
const W = 720;
const H = 380;

const truth = (n: PivotNode): Verdict | null =>
  n.is_malicious ? "malicious" : n.is_decoy ? "benign" : null;

export function PivotWorkbench({ initialLabId }: { initialLabId?: string | null }) {
  const { progress, completeLab } = useProgress();
  const [labId, setLabId] = useState(PIVOT_LABS[0].id);
  const lab = PIVOT_LABS.find((l) => l.id === labId) ?? PIVOT_LABS[0];

  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
  const [activeId, setActiveId] = useState(lab.seed_ioc_id);
  const [family, setFamily] = useState("");
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (initialLabId && PIVOT_LABS.some((l) => l.id === initialLabId)) setLabId(initialLabId);
  }, [initialLabId]);

  useEffect(() => {
    setVerdicts({ [lab.seed_ioc_id]: "malicious" });
    setActiveId(lab.seed_ioc_id);
    setFamily("");
    setChecked(false);
  }, [lab]);

  const pos = useMemo(() => {
    const others = lab.nodes.filter((n) => n.id !== lab.seed_ioc_id);
    const map: Record<string, { x: number; y: number }> = {
      [lab.seed_ioc_id]: { x: W / 2, y: H / 2 },
    };
    others.forEach((n, i) => {
      const a = (i / others.length) * Math.PI * 2 - Math.PI / 2;
      map[n.id] = { x: W / 2 + Math.cos(a) * 270, y: H / 2 + Math.sin(a) * 140 };
    });
    return map;
  }, [lab]);

  const active = lab.nodes.find((n) => n.id === activeId) ?? lab.nodes[0];
  const neighbours = lab.edges
    .filter((e) => e.source === active.id || e.target === active.id)
    .map((e) => ({
      relation: e.relation.replace(/_/g, " "),
      node: lab.nodes.find((n) => n.id === (e.source === active.id ? e.target : e.source)),
      outgoing: e.source === active.id,
    }))
    .filter((x) => x.node);

  const setVerdict = (id: string, v: Verdict | null) => {
    setVerdicts((prev) => {
      const next = { ...prev };
      if (v === null) delete next[id];
      else next[id] = v;
      return next;
    });
    setChecked(false);
  };

  const wrong = lab.nodes.filter((n) => (verdicts[n.id] ?? null) !== truth(n));
  const familyRight = family === lab.expected_malware_family;
  const passed = wrong.length === 0 && familyRight;
  const classified = Object.keys(verdicts).length;

  const check = () => {
    setChecked(true);
    if (passed) completeLab("pivot", lab.id);
  };

  const items = PIVOT_LABS.map((l) => ({
    id: l.id,
    title: l.title,
    meta: `Day ${l.day}`,
    done: progress.pivotDone.includes(l.id),
  }));

  const stroke = (n: PivotNode) =>
    verdicts[n.id] === "malicious" ? "#B83227" : verdicts[n.id] === "benign" ? "#1C7355" : "#8A959F";
  const fill = (n: PivotNode) =>
    verdicts[n.id] === "malicious" ? "#FBEDEB" : verdicts[n.id] === "benign" ? "#E9F4EF" : "#FCFDFB";

  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <LabList label="Pivot labs" items={items} selectedId={lab.id} onSelect={setLabId} />

      <article className="min-w-0 space-y-6">
        <header>
          <p className="text-sm text-dim">Infrastructure pivot, {lab.difficulty} level</p>
          <h2 className="mt-1 text-2xl font-semibold">{lab.title}</h2>
          <p className="mt-3 max-w-prose"><Prose text={lab.scenario} /></p>
          <p className="mt-3 max-w-prose text-sm text-dim">
            Select each node, read its details, and mark it malicious or benign. Every node is
            one or the other. Then name the malware family.
          </p>
          <p className="mt-3">
            <Origin kind="authored" />
          </p>
        </header>

        <div className="sheet overflow-x-auto p-2">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full min-w-[40rem]"
            role="group"
            aria-label="Indicator graph. Select a node to inspect it."
          >
            {lab.edges.map((e, i) => {
              const a = pos[e.source];
              const b = pos[e.target];
              if (!a || !b) return null;
              const hot = e.source === active.id || e.target === active.id;
              return (
                <g key={i}>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={hot ? "#15202B" : "#C3CBC5"}
                    strokeWidth={hot ? 1.75 : 1.25}
                  />
                  {hot && (
                    <text
                      x={(a.x + b.x) / 2}
                      y={(a.y + b.y) / 2 - 5}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="#15202B"
                      stroke="#FCFDFB"
                      strokeWidth="4"
                      paintOrder="stroke"
                    >
                      {e.relation.replace(/_/g, " ")}
                    </text>
                  )}
                </g>
              );
            })}
            {lab.nodes.map((n) => {
              const p = pos[n.id];
              const selected = n.id === active.id;
              const label = n.value.length > 24 ? `${n.value.slice(0, 22)}…` : n.value;
              return (
                <g
                  key={n.id}
                  tabIndex={0}
                  role="button"
                  aria-pressed={selected}
                  aria-label={`${n.type} ${n.value}, ${verdicts[n.id] ?? "unmarked"}`}
                  onClick={() => setActiveId(n.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveId(n.id);
                    }
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={p.x - 84}
                    y={p.y - 23}
                    width="168"
                    height="46"
                    rx="6"
                    fill={fill(n)}
                    stroke={selected ? "#15202B" : stroke(n)}
                    strokeWidth={selected ? 2.5 : 1.5}
                  />
                  <text x={p.x} y={p.y - 5} textAnchor="middle" fontSize="10.5" fill="#56636F">
                    {n.type}
                    {n.id === lab.seed_ioc_id ? " (starting point)" : ""}
                  </text>
                  <text
                    x={p.x}
                    y={p.y + 11}
                    textAnchor="middle"
                    fontSize="11.5"
                    fill="#15202B"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <section className="sheet p-5" aria-live="polite">
          <p className="label">{active.type}</p>
          <p className="ref mt-0.5 break-all text-base font-medium">{active.value}</p>
          <p className="mt-1 text-sm">{active.label}</p>
          {Object.keys(active.metadata).length > 0 && (
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              {Object.entries(active.metadata).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="ref text-dim">{k}</dt>
                  <dd className="ref break-all">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {neighbours.length > 0 && (
            <ul className="mt-3 space-y-0.5 text-sm text-dim">
              {neighbours.map((x, i) => (
                <li key={i}>
                  {x.outgoing ? `This node ${x.relation} ` : ""}
                  <button type="button" className="ref lnk" onClick={() => setActiveId(x.node!.id)}>
                    {x.node!.value}
                  </button>
                  {x.outgoing ? "" : ` ${x.relation} this node`}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Your call on this node">
            {(
              [
                ["malicious", "Malicious"],
                ["benign", "Benign, do not block"],
              ] as const
            ).map(([v, text]) => (
              <button
                key={v}
                type="button"
                aria-pressed={verdicts[active.id] === v}
                className={`btn ${
                  verdicts[active.id] === v
                    ? v === "malicious"
                      ? "border-alarm bg-alarm text-sheet"
                      : "border-clear bg-clear text-sheet"
                    : ""
                }`}
                onClick={() => setVerdict(active.id, v)}
              >
                {text}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-quiet"
              disabled={!verdicts[active.id]}
              onClick={() => setVerdict(active.id, null)}
            >
              Clear
            </button>
          </div>
        </section>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="family" className="label mb-1 block">
              Malware family behind this cluster
            </label>
            <select
              id="family"
              className="field"
              value={family}
              onChange={(e) => {
                setFamily(e.target.value);
                setChecked(false);
              }}
            >
              <option value="">Choose a family</option>
              {FAMILIES.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          <button type="button" className="btn btn-primary" onClick={check} disabled={!family}>
            Check my answer
          </button>
          <span className="pb-2 text-sm text-dim">
            {classified} of {lab.nodes.length} nodes marked
          </span>
        </div>

        {checked && (
          <div
            aria-live="polite"
            className={`rounded-lg border p-5 ${
              passed ? "border-clear/40 bg-clear/5" : "border-caution/40 bg-caution/5"
            }`}
          >
            <p className="font-medium">
              {passed ? (
                <span className="marked">Correct. Lab complete.</span>
              ) : (
                `${wrong.length + (familyRight ? 0 : 1)} thing${
                  wrong.length + (familyRight ? 0 : 1) === 1 ? "" : "s"
                } to look at again`
              )}
            </p>
            {!passed && (
              <>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {wrong.map((n) => (
                    <li key={n.id}>
                      <button type="button" className="ref lnk" onClick={() => setActiveId(n.id)}>
                        {n.value}
                      </button>{" "}
                      {verdicts[n.id] ? "is not what you marked it as." : "still needs a call."}
                    </li>
                  ))}
                  {!familyRight && <li>The malware family is not {family}.</li>}
                </ul>
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer font-medium">Show me why</summary>
                  <ul className="mt-2 space-y-1.5">
                    {wrong.map((n) => (
                      <li key={n.id}>
                        <span className="ref">{n.value}</span>{" "}
                        {truth(n) === null
                          ? "should be left unmarked: the evidence does not settle it."
                          : truth(n) === "benign"
                            ? `is benign. ${n.decoy_reason ?? ""}`
                            : "is attacker infrastructure: follow how it connects to the starting point."}
                      </li>
                    ))}
                    {!familyRight && <li>The family is {lab.expected_malware_family}.</li>}
                  </ul>
                </details>
              </>
            )}
            {passed && (
              <>
                <p className="mt-3 max-w-prose text-sm"><Prose text={lab.explanation} /></p>
                <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                  {Object.entries(lab.diamond_model).map(([k, v]) => (
                    <div key={k}>
                      <dt className="label">{k[0].toUpperCase() + k.slice(1)}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
