// 잔반 예측 계산 모듈
// 잔반은 월·수·금처럼 며칠치를 한 번에 수거하므로, 수거 구간 단위로 묶어서 분석한다.
// 구간마다 "하루 평균 잔반(kg)"을 결과(Y)로, 구간에 포함된 날들의 변수 평균을 설명 변수(X)로 쓴다.

export type DailyRecord = {
  date: string; // YYYY-MM-DD
  menuScore: number | null; // 그날 메뉴 구성 점수 (음식별 기준 점수, 세 끼 평균)
  survey?: number | null; // 학생 선호도 조사 점수 (5점, 그날 끼니 평균)
  store: number | null; // 매점 매출 지수 (최고 매출 = 100)
  lunchGame: boolean; // 점심시간 운동장 경기 예약
  dinnerGame: boolean; // 저녁시간 운동장 경기 예약
  temp: number | null; // 일평균 기온 (℃)
  rain: number | null; // 일강수량 (mm)
  tags: string[]; // 시험, 행사, 귀성 등
  plannedLunch: number | null; // 점심 계획 식수
  plannedDinner: number | null; // 저녁 계획 식수
  actualLunch: number | null; // 점심 실제 식사 인원
  actualDinner: number | null; // 저녁 실제 식사 인원
};

export type CollectionRecord = {
  id: string;
  date: string; // 수거일
  start: string; // 포함 시작일
  end: string; // 포함 마지막 날
  kg: number;
  excluded: boolean; // 분석에서 뺄지
  note: string;
};

export type VariableKey =
  | "survey"
  | "menuScore"
  | "store"
  | "gameSkip"
  | "temp"
  | "dinnerSkip"
  | "lunchSkip"
  | "weekend"
  | "exam";

export type VariableInfo = {
  key: VariableKey;
  label: string;
  unit: string;
  expected: "+" | "-" | "±";
  hint: string;
  binary?: boolean;
};

export const VARIABLES: VariableInfo[] = [
  { key: "survey", label: "선호도 조사 점수", unit: "점", expected: "-", hint: "학생 선호도 조사(5점 만점)의 구간 평균. 좋아하는 메뉴일수록 잔반이 줄 것으로 예상" },
  { key: "menuScore", label: "메뉴 구성 점수", unit: "점", expected: "±", hint: "음식별 기준 점수(고기·특식일수록 높음)의 평균. 선호도와는 다른 값으로, 4월에는 높을수록 잔반 무게가 늘었음" },
  { key: "store", label: "매점 지수", unit: "", expected: "+", hint: "매점을 이용하고 저녁을 거르는 학생이 많아, 저녁 결식을 통해 잔반을 늘릴 것으로 예상" },
  { key: "gameSkip", label: "운동장 결식 인원", unit: "명", expected: "+", hint: "점심·저녁 경기 1건당 정해 둔 인원이 밥을 거른다고 보고 하루 평균을 냄. 비가 기준 이상 온 날은 경기가 없었던 것으로 봄" },
  { key: "temp", label: "평균 기온", unit: "℃", expected: "±", hint: "구간 날짜들의 일평균 기온" },
  { key: "dinnerSkip", label: "저녁 결식 인원", unit: "명", expected: "+", hint: "저녁 계획 식수 − 실제 인원의 하루 평균. 실제 인원을 입력해야 쓸 수 있음" },
  { key: "lunchSkip", label: "점심 결식 인원", unit: "명", expected: "+", hint: "점심 계획 식수 − 실제 인원의 하루 평균. 실제 인원을 입력해야 쓸 수 있음" },
  { key: "weekend", label: "주말 포함", unit: "", expected: "-", hint: "구간에 토·일이 들어가면 1. 주말에는 남는 학생 수가 달라 따로 보정", binary: true },
  { key: "exam", label: "시험 기간", unit: "", expected: "±", hint: "구간에 '시험' 날이 있으면 1", binary: true },
];

export const variableInfo = (key: VariableKey) => VARIABLES.find((v) => v.key === key)!;

export type PeriodRow = {
  id: string;
  date: string;
  start: string;
  end: string;
  days: number;
  kg: number;
  perDay: number;
  excluded: boolean;
  note: string;
  missingDays: number; // 일별 자료가 없는 날 수
  values: Record<VariableKey, number | null>;
};

const toUtc = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10);

export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  const a = toUtc(start);
  const b = toUtc(end);
  if (!(a <= b)) return out;
  for (let t = a; t <= b; t += 86400000) out.push(fromUtc(t));
  return out;
}

export const dayOfWeek = (s: string) => new Date(toUtc(s)).getUTCDay();

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export type BuildOptions = { gamePeople: number; rainCancelMm: number; students: number };
export const DEFAULT_OPTIONS: BuildOptions = { gamePeople: 20, rainCancelMm: 5, students: 375 };

// 운동장 경기 때문에 그날 밥을 거른 인원. 비가 기준 이상 온 날은 경기가 취소된 것으로 본다.
export function gameSkipOf(r: DailyRecord, opts: BuildOptions) {
  if ((r.rain ?? 0) >= opts.rainCancelMm) return 0;
  return opts.gamePeople * ((r.lunchGame ? 1 : 0) + (r.dinnerGame ? 1 : 0));
}

export function buildPeriods(daily: DailyRecord[], collections: CollectionRecord[], opts: BuildOptions = DEFAULT_OPTIONS): PeriodRow[] {
  const byDate = new Map(daily.map((d) => [d.date, d]));
  return [...collections]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((c) => {
      const dates = eachDate(c.start, c.end);
      const recs = dates.map((d) => byDate.get(d)).filter((d): d is DailyRecord => !!d);
      const nums = (pick: (d: DailyRecord) => number | null) =>
        mean(recs.map(pick).filter((x): x is number => x !== null && Number.isFinite(x)));
      const skip = (planned: (d: DailyRecord) => number | null, actual: (d: DailyRecord) => number | null) => {
        if (!recs.length || recs.length < dates.length) return null;
        const xs: number[] = [];
        for (const r of recs) {
          const p = planned(r);
          const a = actual(r);
          if (p === null || a === null) return null;
          xs.push(Math.max(0, p - a));
        }
        return mean(xs);
      };
      const days = Math.max(1, dates.length);
      return {
        id: c.id,
        date: c.date,
        start: c.start,
        end: c.end,
        days,
        kg: c.kg,
        perDay: c.kg / days,
        excluded: c.excluded,
        note: c.note,
        missingDays: dates.length - recs.length,
        values: {
          survey: nums((r) => r.survey ?? null),
          menuScore: nums((r) => r.menuScore),
          store: nums((r) => r.store),
          gameSkip: nums((r) => gameSkipOf(r, opts)),
          temp: nums((r) => r.temp),
          dinnerSkip: skip((r) => r.plannedDinner, (r) => r.actualDinner),
          lunchSkip: skip((r) => r.plannedLunch, (r) => r.actualLunch),
          weekend: dates.some((d) => dayOfWeek(d) === 0 || dayOfWeek(d) === 6) ? 1 : 0,
          exam: recs.some((r) => r.tags.includes("시험")) ? 1 : 0,
        },
      };
    });
}

// 연립방정식 A·x = b 풀이 (부분 피벗 가우스 소거). 풀 수 없으면 null.
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-10) return null;
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

// 최소제곱 회귀: y = b0 + b1·x1 + ...
export function ols(X: number[][], y: number[]): number[] | null {
  const p = X[0].length + 1;
  const XtX = Array.from({ length: p }, () => new Array(p).fill(0));
  const Xty = new Array(p).fill(0);
  X.forEach((row, i) => {
    const r = [1, ...row];
    for (let a = 0; a < p; a++) {
      Xty[a] += r[a] * y[i];
      for (let b = 0; b < p; b++) XtX[a][b] += r[a] * r[b];
    }
  });
  return solve(XtX, Xty);
}

const sd = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
};

export type FitCoef = { key: VariableKey; b: number; beta: number; weight: number; share: number; matchesExpected: boolean | null };
export type FitResult = {
  ok: true;
  n: number;
  keys: VariableKey[];
  intercept: number;
  coefs: FitCoef[];
  r2: number;
  adjR2: number;
  loocvMae: number | null; // 하나씩 빼고 예측했을 때 평균 오차 (kg/일)
  baselineMae: number; // 변수 없이 평균만으로 예측했을 때 같은 방식의 오차
  meanY: number;
  rows: { row: PeriodRow; fitted: number }[];
};
export type FitError = { ok: false; message: string };

export function fitModel(periods: PeriodRow[], keys: VariableKey[]): FitResult | FitError {
  if (!keys.length) return { ok: false, message: "변수를 하나 이상 고르세요." };
  const usable = periods.filter((p) => !p.excluded && keys.every((k) => p.values[k] !== null));
  const n = usable.length;
  if (n < keys.length + 3)
    return { ok: false, message: `분석에 쓸 수 있는 구간이 ${n}개입니다. 변수 ${keys.length}개에는 최소 ${keys.length + 3}개가 필요합니다.` };
  const X = usable.map((p) => keys.map((k) => p.values[k] as number));
  const y = usable.map((p) => p.perDay);
  for (let j = 0; j < keys.length; j++) {
    const col = X.map((r) => r[j]);
    if (sd(col) === 0 || !Number.isFinite(sd(col)))
      return { ok: false, message: `'${variableInfo(keys[j]).label}' 값이 모든 구간에서 같아서 효과를 계산할 수 없습니다.` };
  }
  const coef = ols(X, y);
  if (!coef) return { ok: false, message: "고른 변수들이 서로 너무 겹쳐서 계산할 수 없습니다. 변수를 줄여 보세요." };
  const fitted = X.map((r) => coef[0] + r.reduce((s, x, j) => s + coef[j + 1] * x, 0));
  const meanY = y.reduce((a, b) => a + b, 0) / n;
  const sst = y.reduce((s, v) => s + (v - meanY) ** 2, 0);
  const sse = y.reduce((s, v, i) => s + (v - fitted[i]) ** 2, 0);
  const r2 = sst > 0 ? 1 - sse / sst : 0;
  const adjR2 = 1 - ((1 - r2) * (n - 1)) / (n - keys.length - 1);
  const sdY = sd(y);
  // 설명 기여도: 변수를 넣는 모든 순서에서 R²가 늘어난 양의 평균(일반 우세도). 합하면 전체 R²가 된다.
  const r2Of = (cols: number[]) => {
    if (!cols.length) return 0;
    const c = ols(X.map((r) => cols.map((j) => r[j])), y);
    if (!c) return 0;
    const f = X.map((r) => c[0] + cols.reduce((s, j, t) => s + c[t + 1] * r[j], 0));
    return sst > 0 ? 1 - y.reduce((s, v, i) => s + (v - f[i]) ** 2, 0) / sst : 0;
  };
  const subsetsOf = (arr: number[]) => arr.reduce<number[][]>((acc, x) => acc.concat(acc.map((a) => [...a, x])), [[]]);
  const dominance = keys.map((_, j) => {
    const others = keys.map((__, t) => t).filter((t) => t !== j);
    const bySize = new Map<number, number[]>();
    for (const sub of subsetsOf(others)) {
      const gain = r2Of([...sub, j]) - r2Of(sub);
      bySize.set(sub.length, [...(bySize.get(sub.length) ?? []), gain]);
    }
    const levels = [...bySize.values()].map((g) => g.reduce((a, b) => a + b, 0) / g.length);
    return levels.reduce((a, b) => a + b, 0) / levels.length;
  });
  const domTotal = dominance.reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const betas = keys.map((k, j) => (coef[j + 1] * sd(X.map((r) => r[j]))) / sdY);
  // 하나씩 빼고 다시 맞춘 뒤 뺀 구간을 예측
  const errs: number[] = [];
  for (let i = 0; i < n; i++) {
    const Xi = X.filter((_, k) => k !== i);
    const yi = y.filter((_, k) => k !== i);
    const c = ols(Xi, yi);
    if (!c) continue;
    const pred = c[0] + X[i].reduce((s, x, j) => s + c[j + 1] * x, 0);
    errs.push(Math.abs(pred - y[i]));
  }
  const baseErrs = y.map((v) => Math.abs((y.reduce((a, b) => a + b, 0) - v) / (n - 1) - v));
  return {
    ok: true,
    n,
    keys,
    intercept: coef[0],
    coefs: keys.map((k, j) => {
      const exp = variableInfo(k).expected;
      const b = coef[j + 1];
      return { key: k, b, beta: betas[j], weight: Math.max(0, dominance[j]) / domTotal, share: dominance[j], matchesExpected: exp === "±" ? null : exp === "+" ? b > 0 : b < 0 };
    }),
    r2,
    adjR2,
    loocvMae: errs.length === n ? errs.reduce((a, b) => a + b, 0) / n : null,
    baselineMae: baseErrs.reduce((a, b) => a + b, 0) / n,
    meanY,
    rows: usable.map((row, i) => ({ row, fitted: fitted[i] })),
  };
}

export function predictWaste(fit: FitResult, inputs: Partial<Record<VariableKey, number>>, days: number) {
  const perDay = Math.max(0, fit.intercept + fit.coefs.reduce((s, c) => s + c.b * (inputs[c.key] ?? 0), 0));
  const err = fit.loocvMae ?? 0;
  return {
    perDay,
    total: perDay * days,
    low: Math.max(0, (perDay - err) * days),
    high: (perDay + err) * days,
  };
}
