import { Repositories } from '../data/repositories';

type Path = {
  [G in keyof Repositories]: `${G & string}.${keyof Repositories[G] & string}`;
}[keyof Repositories];

/**
 * Lets a test make any repository call fail: `fail('pantry.add')` fails the next call,
 * `fail('shoppingList.update', { times: 2 })` the next two, and `{ afterRun: true }` lets the
 * call do its work first and then fail, like an answer that never arrived. `mend()` stops all.
 * The repositories are changed in place, so whatever was built on them fails too.
 */
export function failOnDemand(repos: Repositories) {
  const plans = new Map<string, { times: number; afterRun: boolean }>();
  for (const [group, methods] of Object.entries(repos)) {
    const target = methods as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const [name, original] of Object.entries(target)) {
      target[name] = async (...args: unknown[]) => {
        const plan = plans.get(`${group}.${name}`);
        const fails = !!plan && plan.times > 0;
        if (fails) plan.times--;
        if (fails && !plan.afterRun) throw new Error(`${group}.${name} failed on demand`);
        const result = await original.apply(methods, args);
        if (fails) throw new Error(`${group}.${name} failed on demand, after it ran`);
        return result;
      };
    }
  }
  return {
    fail(path: Path, options: { times?: number; afterRun?: boolean } = {}) {
      plans.set(path, { times: options.times ?? 1, afterRun: options.afterRun ?? false });
    },
    mend() {
      plans.clear();
    },
  };
}
