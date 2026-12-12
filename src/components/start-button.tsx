"use client";
import { useTransition } from "react";
import { startRun } from "@/server/actions";
import { Button, type ButtonProps } from "@/components/ui/button";

export function StartButton({ scenarioId, children, ...props }: { scenarioId: string } & ButtonProps) {
  const [pending, start] = useTransition();
  return (
    <Button {...props} disabled={pending} onClick={() => start(() => startRun(scenarioId))}>
      {pending ? "Starting…" : children}
    </Button>
  );
}
