import type { FullResult, Reporter, TestCase, TestResult, TestStep } from '@playwright/test/reporter';
import { mkdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import type { UiInteraction } from './ui-coverage-recorder';

/**
 * Pairs the interactions logged by ui-coverage-recorder.ts with the test's
 * assertions and writes e2e/coverage/out/ui-coverage.json.
 *
 * Depth of one (test, element) pair:
 *   - "thorough": at least one assertion ran after the test touched the element
 *     and before it moved on to a different element - the test checked what the
 *     interaction did;
 *   - "shallow": the test touched the element and went on without checking
 *     anything in between (e.g. it only opened a menu to reach an item, or the
 *     assertion that follows belongs to a later step).
 * An assertion is an `expect(...)` step, `expect.poll`, or a wait for a
 * function/condition (pw:api "Wait for ..."), since several specs assert that way.
 */
interface Hit {
  test: string;
  file: string;
  line: number;
  project: string;
  status: string;
  /** Number of assertions directly after the interaction (max over all interactions with the element). */
  checks: number;
  /** How often the test touched the element. */
  count: number;
  kinds: string[];
  synthetic: boolean;
}

const isCheck = (step: TestStep): boolean =>
  step.category === 'expect' || (step.category === 'pw:api' && /^(wait for|expect)/i.test(step.title));

export default class UiCoverageReporter implements Reporter {
  private checks = new Map<string, number[]>();
  private results = new Map<string, { test: TestCase; result: TestResult; checks: number[] }>();

  onStepEnd(test: TestCase, result: TestResult, step: TestStep): void {
    if (!isCheck(step)) return;
    // A retrying assertion that wraps another (e.g. expect.poll) counts once.
    if (step.parent && isCheck(step.parent)) return;
    const id = `${test.id}#${result.retry}`;
    if (!this.checks.has(id)) this.checks.set(id, []);
    this.checks.get(id)!.push(step.startTime.getTime());
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    // A retry replaces the earlier attempt.
    this.results.set(test.id, { test, result, checks: this.checks.get(`${test.id}#${result.retry}`) ?? [] });
  }

  onEnd(_result: FullResult): void {
    const elements: Record<string, Hit[]> = {};
    const tests: { title: string; file: string; line: number; project: string; status: string; checks: number; touched: number }[] = [];
    for (const { test, result, checks } of this.results.values()) {
      const attachment = result.attachments.find((a) => a.name === 'ui-coverage.json');
      const title = test.titlePath().slice(3).join(' › ');
      const file = path.basename(test.location.file);
      const project = test.parent.project()?.name ?? '';
      const interactions: UiInteraction[] = attachment?.body ? JSON.parse(attachment.body.toString()) : [];
      checks.sort((a, b) => a - b);
      const end = result.startTime.getTime() + result.duration;
      const perKey = new Map<string, Hit>();
      interactions.forEach((it, i) => {
        // The window of this interaction ends where the test touches a different element.
        let next = end;
        for (let j = i + 1; j < interactions.length; j++) {
          if (interactions[j].key !== it.key) {
            next = interactions[j].t;
            break;
          }
        }
        const n = checks.filter((c) => c >= it.t && c < next).length;
        const hit = perKey.get(it.key) ?? {
          test: title, file, line: test.location.line, project, status: result.status,
          checks: 0, count: 0, kinds: [], synthetic: false,
        };
        hit.checks = Math.max(hit.checks, n);
        hit.count++;
        if (!hit.kinds.includes(it.kind)) hit.kinds.push(it.kind);
        hit.synthetic ||= !it.trusted;
        perKey.set(it.key, hit);
      });
      for (const [key, hit] of perKey) (elements[key] ??= []).push(hit);
      tests.push({ title, file, line: test.location.line, project, status: result.status, checks: checks.length, touched: perKey.size });
    }
    const out = path.join(__dirname, 'out');
    mkdirSync(out, { recursive: true });
    writeFileSync(
      path.join(out, 'ui-coverage.json'),
      JSON.stringify({ generated: new Date().toISOString(), tests, elements }, null, 1),
    );
    // eslint-disable-next-line no-console
    console.log(`[ui-coverage] ${tests.length} tests, ${Object.keys(elements).length} elements → ${path.join(out, 'ui-coverage.json')}`);
  }
}
