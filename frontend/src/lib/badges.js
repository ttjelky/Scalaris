/** Найближча ціль: де вже пройдено найбільшу частину; порівну — перша за списком */
export function nearestGoal(badges) {
  return badges.filter((b) => !b.earned).reduce(
    (best, b) => (!best || b.progress / b.target > best.progress / best.target ? b : best),
    null,
  );
}
