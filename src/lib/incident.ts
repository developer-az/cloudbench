/** Scoring and lookups for the incident runbook lesson. Nothing here changes its inputs. */

export type Level = 1 | 2 | 3;
export type Band = 'low' | 'medium' | 'high';
export type StepId = 'triage' | 'contain' | 'communicate' | 'root-cause';

export interface Risk {
  id: string;
  name: string;
  likelihood: Level;
  impact: Level;
}

export interface Choice {
  id: string;
  label: string;
  outcome: string;
  quality: 'best' | 'costly' | 'worse';
}

export interface RunbookStep {
  id: StepId;
  prompt: string;
  choices: Choice[];
}

export interface System {
  id: string;
  name: string;
  sensitive: boolean;
}

export interface Account {
  name: string;
  /** System ids this account can open. */
  canReach: string[];
}

export function riskScore(risk: Pick<Risk, 'likelihood' | 'impact'>): number {
  return risk.likelihood * risk.impact;
}

/** 1 to 2 is low, 3 to 4 is medium, 6 to 9 is high. (5 cannot occur on a 3 x 3 grid.) */
export function riskBand(score: number): Band {
  if (score <= 2) return 'low';
  if (score <= 4) return 'medium';
  return 'high';
}

/** Highest score first. Ties go to the higher impact, then to the name in alphabetical order. */
export function rankRisks(risks: readonly Risk[]): Risk[] {
  return [...risks].sort(
    (a, b) => riskScore(b) - riskScore(a) || b.impact - a.impact || a.name.localeCompare(b.name),
  );
}

export function gridCell(risks: readonly Risk[], likelihood: Level, impact: Level): Risk[] {
  return risks.filter((risk) => risk.likelihood === likelihood && risk.impact === impact);
}

/** The systems an account can open, and which of them hold sensitive data. */
export function blastRadius(
  account: Account,
  systems: readonly System[],
): { exposed: System[]; sensitive: System[] } {
  const exposed = systems.filter((system) => account.canReach.includes(system.id));
  return { exposed, sensitive: exposed.filter((system) => system.sensitive) };
}

export function outcomeFor(steps: readonly RunbookStep[], stepId: StepId, choiceId: string): Choice {
  const choice = steps.find((step) => step.id === stepId)?.choices.find((item) => item.id === choiceId);
  if (!choice) throw new Error(`No choice ${choiceId} for step ${stepId}`);
  return choice;
}

/** The picks as ordered text lines, in runbook order, skipping steps not yet picked. */
export function timeline(steps: readonly RunbookStep[], picks: Partial<Record<StepId, string>>): string[] {
  const lines: string[] = [];
  for (const step of steps) {
    const id = picks[step.id];
    if (!id) continue;
    lines.push(`${lines.length + 1}. ${step.id}: ${outcomeFor(steps, step.id, id).label}`);
  }
  return lines;
}
