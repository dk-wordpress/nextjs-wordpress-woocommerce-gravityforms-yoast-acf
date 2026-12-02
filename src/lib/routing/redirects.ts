/**
 * Правила плагина Redirection (через headless/v1/redirects) и их сопоставление с URL — как это делает
 * Redirection на стороне WP: точное совпадение пути (по умолчанию без учёта регистра и слэша в конце, query
 * не важен) или регулярное выражение по пути с query, с подстановкой $1, $2… в адрес. Чистая функция — с тестами.
 *
 * Redirection plugin rules (via headless/v1/redirects) and matching them against a URL — the way Redirection
 * does it on WP: an exact path match (by default case-insensitive, trailing slash and query ignored) or a regex
 * over path + query, with $1, $2… substituted into the target. A pure function — tested.
 */
export interface RedirectRule {
  source: string;
  regex: boolean;
  /** 301/302/303/307/308 — редирект; 404/410 — «ошибка» (страницы нет / удалена навсегда). / redirect or error. */
  code: number;
  target: string | null;
  /** Учитывать регистр. / Case-sensitive. */
  case: boolean;
  /** Игнорировать слэш в конце. / Ignore a trailing slash. */
  trailing: boolean;
}

export type RedirectHit = { code: number; target: string | null };

const normalize = (path: string, rule: RedirectRule) => {
  let p = path.split("?")[0] || "/";
  if (rule.trailing && p.length > 1) p = p.replace(/\/+$/, "");
  return rule.case ? p : p.toLowerCase();
};

export function matchRedirect(pathWithQuery: string, rules: RedirectRule[]): RedirectHit | null {
  for (const rule of rules) {
    if (rule.regex) {
      let re: RegExp;
      try {
        re = new RegExp(rule.source, rule.case ? "" : "i");
      } catch {
        continue; // PCRE-синтаксис, которого нет в JS, — правило пропускаем. / PCRE-only syntax — skip the rule.
      }
      const m = pathWithQuery.match(re);
      if (m) {
        const target = rule.target?.replace(/\$(\d+)/g, (_, n: string) => m[Number(n)] ?? "") ?? null;
        return { code: rule.code, target };
      }
    } else if (normalize(pathWithQuery, rule) === normalize(rule.source, rule)) {
      return { code: rule.code, target: rule.target };
    }
  }
  return null;
}
