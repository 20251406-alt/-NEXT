"use client";
import {useTeam} from "./Team";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_OPTIONS,
  VARIABLES,
  buildPeriods,
  gameSkipOf,
  eachDate,
  fitModel,
  predictWaste,
  variableInfo,
  type BuildOptions,
  type CollectionRecord,
  type DailyRecord,
  type FitResult,
  type VariableKey,
} from "../lib/waste-model";
import { HANIL_APRIL_COLLECTIONS, HANIL_APRIL_DAILY } from "../lib/hanil-april-2026";

type SchoolLike = { id: string; name: string };
type SchoolData = { daily: DailyRecord[]; collections: CollectionRecord[]; keys: VariableKey[]; opts?: BuildOptions };
type Saved = Record<string, SchoolData>;

const STORAGE_KEY = "geupsik-next-waste-v1";
const DEFAULT_KEYS: VariableKey[] = ["survey", "weekend"];
const empty = (): SchoolData => ({ daily: [], collections: [], keys: DEFAULT_KEYS });
const newId = () => globalThis.crypto?.randomUUID?.() ?? `w-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const fmt = (n: number | null | undefined, d = 1) => (n === null || n === undefined || !Number.isFinite(n) ? "-" : n.toFixed(d));
const md = (s: string) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const weekday = (s: string) => WEEK[new Date(`${s}T00:00:00Z`).getUTCDay()];
const numOrNull = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));

function Tile({ label, value, sub, tone = "green" }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <article className={`metric ${tone}`}>
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{sub}</span>
    </article>
  );
}

const EMPTY_SAVED: Saved={};
export function WastePrediction({ school,teamId,practice }: { practice?:boolean; school: SchoolLike;teamId?:string }) {
  const {value:saved,set:setSaved,panel,loaded}=useTeam<Saved>(teamId,"waste",EMPTY_SAVED);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if(teamId||practice)return;
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) setSaved(JSON.parse(raw));
      } catch {}
      setReady(true);
    });
  }, [teamId,setSaved,practice]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {}
  }, [saved, ready]);

  const data = saved[school.id] ?? empty();
  const update = (fn: (d: SchoolData) => SchoolData) => setSaved((s) => ({ ...s, [school.id]: fn(s[school.id] ?? empty()) }));
  const opts = data.opts ?? DEFAULT_OPTIONS;
  const keys = data.keys.filter((k) => VARIABLES.some((v) => v.key === k));
  const periods = useMemo(() => buildPeriods(data.daily, data.collections, opts), [data.daily, data.collections, opts]);
  const fit = useMemo(() => fitModel(periods, keys), [periods, keys]);
  const usableCount = periods.filter((p) => !p.excluded).length;
  const avgPerDay = usableCount ? periods.filter((p) => !p.excluded).reduce((s, p) => s + p.perDay, 0) / usableCount : null;

  const loadApril = () => {
    if ((data.daily.length || data.collections.length) && !window.confirm("지금 저장된 잔반 자료를 2026년 4월 실제 자료로 바꿀까요?")) return;
    update((d) => ({ ...d, daily: HANIL_APRIL_DAILY.map((r) => ({ ...r, tags: [...r.tags] })), collections: HANIL_APRIL_COLLECTIONS.map((c) => ({ ...c })) }));
  };

  if(teamId&&!loaded)return panel;
  if (!teamId&&!ready&&!practice) return <section className="card"><p>잔반 자료를 불러오는 중입니다.</p></section>;

  return (
    <>{panel}
      <section className="card waste-intro">
        <div className="card-head">
          <div>
            <h2 data-tour="period">잔반은 수거 구간 단위로 예측합니다</h2>
            <p>
              잔반은 월·수·금에 2~3일치를 한 번에 수거하므로, 수거 구간마다 하루 평균 잔반(kg)을 결과로 놓고 그 기간의 메뉴 점수·매점·운동장·날씨 평균으로 설명합니다.
              변수별 가중치는 표준화 회귀계수로 계산합니다.
            </p>
          </div>
        </div>
        <div className="alert blue small">
          학생들이 점심은 대부분 먹지만 저녁은 매점을 이용하고 거르는 경우가 많습니다. 그래서 매점 지수는 저녁 결식을 거쳐 잔반에 영향을 준다고 봅니다.
          일별 자료에 저녁 실제 인원을 입력하면 &lsquo;저녁 결식 인원&rsquo; 변수를 직접 쓸 수 있습니다.
        </div>
        {school.id === "hanil" && (
          <div className="toolbar">
            <button className="primary" onClick={loadApril}>
              {data.collections.length ? "2026년 4월 실제 자료 다시 불러오기" : "2026년 4월 실제 자료 불러오기"}
            </button>
          </div>
        )}
      </section>

      <section className="metrics">
        <Tile label="잔반 수거 기록" value={`${data.collections.length}건`} sub={`분석 포함 ${usableCount}건`} />
        <Tile label="일별 자료" value={`${data.daily.length}일`} sub="메뉴·매점·운동장·날씨" tone="teal" />
        <Tile label="평균 하루 잔반" value={avgPerDay === null ? "-" : `${fmt(avgPerDay)}kg`} sub="분석 포함 구간 기준" tone="amber" />
        <Tile
          label="예측 평균 오차"
          value={fit.ok && fit.loocvMae !== null ? `±${fmt(fit.loocvMae)}kg` : "-"}
          sub="하나씩 빼고 예측한 하루 오차"
          tone="blue"
        />
      </section>

      <ModelCard periods={periods} fit={fit} keys={keys} setKeys={(k) => update((d) => ({ ...d, keys: k }))} opts={opts} setOpts={(o) => update((d) => ({ ...d, opts: o }))} />
      {fit.ok && <PredictCard fit={fit} lastValues={periods.filter((p) => !p.excluded).at(-1)?.values} />}
      <CollectionsCard data={data} periods={periods} update={update} />
      <DailyCard data={data} update={update} opts={opts} />
    </>
  );
}

function ModelCard({
  periods,
  fit,
  keys,
  setKeys,
  opts,
  setOpts,
}: {
  periods: ReturnType<typeof buildPeriods>;
  fit: ReturnType<typeof fitModel>;
  keys: VariableKey[];
  setKeys: (k: VariableKey[]) => void;
  opts: BuildOptions;
  setOpts: (o: BuildOptions) => void;
}) {
  const available = (k: VariableKey) => periods.some((p) => !p.excluded && p.values[k] !== null);
  const toggle = (k: VariableKey) => setKeys(keys.includes(k) ? keys.filter((x) => x !== k) : [...keys, k]);
  const n = fit.ok ? fit.n : periods.filter((p) => !p.excluded).length;
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>변수 고르기와 가중치</h2>
          <p>구간 수가 적으면 변수를 2~3개로 줄이는 것이 안정적입니다. 변수 하나에 구간 5개 이상을 권장합니다.</p>
        </div>
      </div>
      <div className="chips">
        {VARIABLES.map((v) => (
          <button
            key={v.key}
            type="button"
            title={v.hint}
            disabled={!available(v.key)}
            className={`chip ${keys.includes(v.key) ? "selected" : ""}`}
            onClick={() => toggle(v.key)}
          >
            {v.label}
            {!available(v.key) ? " (자료 없음)" : ""}
          </button>
        ))}
      </div>
      {keys.includes("gameSkip") && (
        <div className="waste-opts">
          <label>
            경기 1건당 결식 인원
            <div className="suffix">
              <input type="number" min={0} value={opts.gamePeople} onChange={(e) => setOpts({ ...opts, gamePeople: Math.max(0, Number(e.target.value) || 0) })} />
              <span>명</span>
            </div>
          </label>
          <label>
            이만큼 비가 오면 경기 취소
            <div className="suffix">
              <input type="number" min={0} step="0.5" value={opts.rainCancelMm} onChange={(e) => setOpts({ ...opts, rainCancelMm: Math.max(0, Number(e.target.value) || 0) })} />
              <span>mm 이상</span>
            </div>
          </label>
          <label>
            전교생
            <div className="suffix">
              <input type="number" min={1} value={opts.students} onChange={(e) => setOpts({ ...opts, students: Math.max(1, Number(e.target.value) || 1) })} />
              <span>명</span>
            </div>
          </label>
          <p className="muted-copy">하루 강수량만 있어서, 비가 경기 시간과 겹쳤는지는 알 수 없습니다. 점심·저녁 시간대 시간별 강수량이 있으면 더 정확해집니다.</p>
        </div>
      )}
      {keys.includes("store") && keys.includes("dinnerSkip") && (
        <div className="alert red small">매점 지수와 저녁 결식 인원을 같이 넣으면 매점 효과를 두 번 셀 수 있습니다. 저녁 결식 인원이 있으면 그쪽만 쓰는 것을 권장합니다.</div>
      )}
      {keys.length > 0 && n < keys.length * 5 && (
        <div className="alert ownership small">구간 {n}개에 변수 {keys.length}개입니다. 결과가 자료 몇 개에 크게 흔들릴 수 있으니 경향을 보는 용도로 쓰세요.</div>
      )}
      {!fit.ok ? (
        <div className="empty">
          <b>계산 불가</b>
          <strong>{fit.message}</strong>
          <p>수거 기록과 일별 자료를 더 입력하거나 변수를 줄여 보세요.</p>
        </div>
      ) : (
        <>
          <p className="waste-formula">
            하루 예상 잔반(kg) = {fmt(fit.intercept)}
            {fit.coefs.map((c) => ` ${c.b < 0 ? "−" : "+"} ${fmt(Math.abs(c.b), 2)} × ${variableInfo(c.key).label}`).join("")}
          </p>
          <div className="waste-table-wrap">
            <table className="waste-table">
              <thead>
                <tr>
                  <th>변수</th>
                  <th>계수</th>
                  <th>표준화 계수</th>
                  <th>설명 기여도</th>
                  <th>예상 방향</th>
                </tr>
              </thead>
              <tbody>
                {fit.coefs.map((c) => (
                  <tr key={c.key}>
                    <td>{variableInfo(c.key).label}</td>
                    <td>{fmt(c.b, 2)}</td>
                    <td>{fmt(c.beta, 2)}</td>
                    <td>
                      <div className="waste-weight">
                        <span style={{ width: `${Math.round(c.weight * 100)}%` }} />
                        <b>{Math.round(c.weight * 100)}%</b>
                      </div>
                    </td>
                    <td>{c.matchesExpected === null ? "방향 미정" : c.matchesExpected ? "예상과 같음" : "예상과 반대"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted-copy">
            구간 {fit.n}개 · 설명력(R²) {fmt(fit.r2, 2)} · 조정 R² {fmt(fit.adjR2, 2)} · 하나씩 빼고 예측한 평균 오차 하루 {fmt(fit.loocvMae)}kg
          </p>
          {fit.loocvMae !== null && (
            <p className={`waste-compare ${fit.loocvMae < fit.baselineMae ? "good" : "bad"}`}>
              변수 없이 평균만 쓰면 하루 {fmt(fit.baselineMae)}kg 틀립니다. 이 식은 {fmt(fit.loocvMae)}kg으로{" "}
              {fit.loocvMae < fit.baselineMae
                ? `${Math.round((1 - fit.loocvMae / fit.baselineMae) * 100)}% 줄였습니다.`
                : "오히려 더 틀립니다. 이 변수 조합은 쓰지 않는 것이 낫습니다."}
            </p>
          )}
          <p className="muted-copy">설명 기여도는 변수를 넣는 모든 순서에서 설명력(R²)이 늘어난 양을 평균 낸 비율입니다. 변수끼리 겹쳐도 합이 100%로 맞습니다.</p>
          <FitChart fit={fit} />
        </>
      )}
    </section>
  );
}

function FitChart({ fit }: { fit: FitResult }) {
  const rows = fit.rows;
  const w = 640;
  const h = 220;
  const pad = 30;
  const max = Math.max(...rows.map((r) => Math.max(r.row.perDay, r.fitted)), 1) * 1.1;
  const step = (w - pad * 2) / rows.length;
  const yOf = (v: number) => h - pad - (v / max) * (h - pad * 2);
  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="구간별 실제 잔반과 예측 잔반 비교">
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} className="axis" />
        {rows.map((r, i) => {
          const x = pad + i * step + step * 0.2;
          return (
            <g key={r.row.id}>
              <rect x={x} y={yOf(r.row.perDay)} width={step * 0.6} height={h - pad - yOf(r.row.perDay)} className="waste-bar" rx={3} />
              <circle cx={x + step * 0.3} cy={yOf(r.fitted)} r={4} className="waste-dot" />
              <text x={x + step * 0.3} y={h - 10} textAnchor="middle">
                {md(r.row.date)}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="legend">
        <span className="dot green" />실제 하루 평균 잔반 <span className="dot teal" />식으로 계산한 값
      </div>
    </div>
  );
}

function PredictCard({ fit, lastValues }: { fit: FitResult; lastValues?: Record<VariableKey, number | null> }) {
  const [days, setDays] = useState(2);
  const [inputs, setInputs] = useState<Partial<Record<VariableKey, string>>>({});
  const values: Partial<Record<VariableKey, number>> = {};
  let missing = false;
  for (const c of fit.coefs) {
    const raw = inputs[c.key];
    const v = variableInfo(c.key).binary ? (raw === "1" ? 1 : 0) : numOrNull(raw ?? "");
    if (v === null) missing = true;
    else values[c.key] = v;
  }
  const result = missing ? null : predictWaste(fit, values, days);
  const fillLast = () => {
    if (!lastValues) return;
    const next: Partial<Record<VariableKey, string>> = {};
    for (const c of fit.coefs) {
      const v = lastValues[c.key];
      if (v !== null && v !== undefined) next[c.key] = variableInfo(c.key).binary ? String(v) : String(Math.round(v * 100) / 100);
    }
    setInputs(next);
  };
  return (
    <section className="card">
      <div className="card-head waste-head">
        <div>
          <h2>다음 수거 잔반 예측</h2>
          <p>다음 수거 구간의 예상 값을 넣으면 위의 식으로 잔반을 계산합니다. 값은 그 구간 날짜들의 하루 평균으로 넣습니다.</p>
        </div>
        <button className="ghost" type="button" onClick={fillLast} disabled={!lastValues}>
          최근 구간 값으로 채우기
        </button>
      </div>
      <div className="form-grid three">
        <label>
          수거 구간 일수
          <div className="suffix">
            <input type="number" min={1} max={7} value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))} />
            <span>일</span>
          </div>
        </label>
        {fit.coefs.map((c) => {
          const info = variableInfo(c.key);
          return info.binary ? (
            <label key={c.key} className="check">
              <input type="checkbox" checked={inputs[c.key] === "1"} onChange={(e) => setInputs({ ...inputs, [c.key]: e.target.checked ? "1" : "0" })} />
              {info.label}
            </label>
          ) : (
            <label key={c.key}>
              {info.label}
              <div className="suffix">
                <input type="number" step="any" value={inputs[c.key] ?? ""} onChange={(e) => setInputs({ ...inputs, [c.key]: e.target.value })} />
                <span>{info.unit}</span>
              </div>
            </label>
          );
        })}
      </div>
      {result ? (
        <div className="waste-result">
          <div>
            <p>예상 하루 잔반</p>
            <strong>
              {fmt(result.perDay)}
              <small>kg</small>
            </strong>
          </div>
          <div>
            <p>수거 구간 합계 ({days}일)</p>
            <strong>
              {fmt(result.total, 0)}
              <small>kg</small>
            </strong>
            <span>
              범위 {fmt(result.low, 0)}~{fmt(result.high, 0)}kg
            </span>
          </div>
        </div>
      ) : (
        <p className="muted-copy">고른 변수의 값을 모두 넣으면 예측이 나옵니다.</p>
      )}
      <p className="muted-copy">참고용 예측입니다. 범위는 지난 자료에서 하나씩 빼고 예측했을 때의 평균 오차로 잡았습니다.</p>
    </section>
  );
}

function CollectionsCard({
  data,
  periods,
  update,
}: {
  data: SchoolData;
  periods: ReturnType<typeof buildPeriods>;
  update: (fn: (d: SchoolData) => SchoolData) => void;
}) {
  const [f, setF] = useState({ date: "", start: "", end: "", kg: "", note: "" });
  const valid = f.date && f.start && f.end && f.start <= f.end && Number(f.kg) >= 0 && f.kg !== "";
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    update((d) => ({
      ...d,
      collections: [...d.collections, { id: newId(), date: f.date, start: f.start, end: f.end, kg: Number(f.kg), excluded: false, note: f.note.trim() }],
    }));
    setF({ date: "", start: "", end: "", kg: "", note: "" });
  };
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>잔반 수거 기록</h2>
          <p>수거일과 그 수거에 들어간 날짜 범위를 함께 적습니다. 예: 수요일 수거 = 화~수, 월요일 수거 = 토~월.</p>
        </div>
      </div>
      <form className="form-grid three" onSubmit={add}>
        <label>
          수거일
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </label>
        <label>
          포함 시작일
          <input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
        </label>
        <label>
          포함 마지막 날
          <input type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
        </label>
        <label>
          수거량
          <div className="suffix">
            <input type="number" min={0} step="0.1" data-tour="kg" value={f.kg} onChange={(e) => setF({ ...f, kg: e.target.value })} />
            <span>kg</span>
          </div>
        </label>
        <label className="wide">
          메모
          <input data-tour="memo" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="예: 의무귀성 포함" />
        </label>
        <button className="primary" type="submit" disabled={!valid}>
          수거 기록 추가
        </button>
      </form>
      {periods.length ? (
        <div className="waste-table-wrap">
          <table className="waste-table">
            <thead>
              <tr>
                <th>수거일</th>
                <th>포함 기간</th>
                <th>수거량</th>
                <th>하루 평균</th>
                <th>일별 자료</th>
                <th>분석</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.id} className={p.excluded ? "waste-excluded" : ""}>
                  <td>
                    {md(p.date)} ({weekday(p.date)})
                  </td>
                  <td>
                    {md(p.start)}~{md(p.end)} · {p.days}일
                  </td>
                  <td>{fmt(p.kg, 0)}kg</td>
                  <td>{fmt(p.perDay)}kg</td>
                  <td>{p.missingDays ? `${p.missingDays}일 빠짐` : "있음"}</td>
                  <td>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!p.excluded}
                        onChange={(e) =>
                          update((d) => ({ ...d, collections: d.collections.map((c) => (c.id === p.id ? { ...c, excluded: !e.target.checked } : c)) }))
                        }
                      />
                      {p.excluded ? "제외" : "포함"}
                    </label>
                    {p.note && <small className="waste-note">{p.note}</small>}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="danger-outline"
                      onClick={() => {
                        if (window.confirm(`${md(p.date)} 수거 기록을 삭제할까요?`)) update((d) => ({ ...d, collections: d.collections.filter((c) => c.id !== p.id) }));
                      }}
                    >
                      삭제
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <b>데이터 없음</b>
          <strong>아직 수거 기록이 없습니다</strong>
          <p>위 칸에 수거 기록을 입력하세요.</p>
        </div>
      )}
      {data.collections.length > 0 && <p className="muted-copy">일별 자료가 빠진 날은 평균에서 빠집니다. 수거 범위의 날짜가 모두 있어야 결식 인원 변수를 쓸 수 있습니다.</p>}
    </section>
  );
}

const blankDay = (date = "") => ({
  date,
  menuScore: "",
  survey: "",
  store: "",
  lunchGame: false,
  dinnerGame: false,
  temp: "",
  rain: "",
  exam: false,
  plannedLunch: "",
  plannedDinner: "",
  actualLunch: "",
  actualDinner: "",
});

function DailyCard({ data, update, opts }: { data: SchoolData; update: (fn: (d: SchoolData) => SchoolData) => void; opts: BuildOptions }) {
  const [f, setF] = useState(blankDay());
  const rows = [...data.daily].sort((a, b) => a.date.localeCompare(b.date));
  const edit = (r: DailyRecord) =>
    setF({
      date: r.date,
      menuScore: r.menuScore?.toString() ?? "",
      survey: r.survey?.toString() ?? "",
      store: r.store?.toString() ?? "",
      lunchGame: r.lunchGame,
      dinnerGame: r.dinnerGame,
      temp: r.temp?.toString() ?? "",
      rain: r.rain?.toString() ?? "",
      exam: r.tags.includes("시험"),
      plannedLunch: r.plannedLunch?.toString() ?? "",
      plannedDinner: r.plannedDinner?.toString() ?? "",
      actualLunch: r.actualLunch?.toString() ?? "",
      actualDinner: r.actualDinner?.toString() ?? "",
    });
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.date) return;
    update((d) => {
      const prev = d.daily.find((r) => r.date === f.date);
      const otherTags = (prev?.tags ?? []).filter((t) => t !== "시험");
      const rec: DailyRecord = {
        date: f.date,
        menuScore: numOrNull(f.menuScore),
        survey: numOrNull(f.survey),
        store: numOrNull(f.store),
        lunchGame: f.lunchGame,
        dinnerGame: f.dinnerGame,
        temp: numOrNull(f.temp),
        rain: numOrNull(f.rain),
        tags: f.exam ? [...otherTags, "시험"] : otherTags,
        plannedLunch: numOrNull(f.plannedLunch),
        plannedDinner: numOrNull(f.plannedDinner),
        actualLunch: numOrNull(f.actualLunch),
        actualDinner: numOrNull(f.actualDinner),
      };
      return { ...d, daily: [...d.daily.filter((r) => r.date !== f.date), rec] };
    });
    setF(blankDay());
  };
  const exists = data.daily.some((r) => r.date === f.date);
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 data-tour="daily">일별 자료</h2>
          <p>날짜를 고르고 값을 넣습니다. 이미 있는 날짜는 덮어씁니다. 표에서 &lsquo;수정&rsquo;을 누르면 그 날 값이 위로 올라옵니다.</p>
        </div>
      </div>
      <form className="form-grid three" onSubmit={save}>
        <label>
          날짜
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </label>
        <label>
          선호도 조사 점수 (5점)
          <input type="number" step="any" value={f.survey} onChange={(e) => setF({ ...f, survey: e.target.value })} />
        </label>
        <label>
          메뉴 구성 점수
          <input type="number" step="any" value={f.menuScore} onChange={(e) => setF({ ...f, menuScore: e.target.value })} />
        </label>
        <label>
          매점 지수
          <input type="number" step="any" value={f.store} onChange={(e) => setF({ ...f, store: e.target.value })} />
        </label>
        <label>
          평균 기온
          <div className="suffix">
            <input type="number" step="any" value={f.temp} onChange={(e) => setF({ ...f, temp: e.target.value })} />
            <span>℃</span>
          </div>
        </label>
        <label>
          강수량
          <div className="suffix">
            <input type="number" step="any" value={f.rain} onChange={(e) => setF({ ...f, rain: e.target.value })} />
            <span>mm</span>
          </div>
        </label>
        <div className="waste-checks">
          <label className="check">
            <input type="checkbox" checked={f.lunchGame} onChange={(e) => setF({ ...f, lunchGame: e.target.checked })} />
            점심 운동장 경기
          </label>
          <label className="check">
            <input type="checkbox" checked={f.dinnerGame} onChange={(e) => setF({ ...f, dinnerGame: e.target.checked })} />
            저녁 운동장 경기
          </label>
          <label className="check">
            <input type="checkbox" checked={f.exam} onChange={(e) => setF({ ...f, exam: e.target.checked })} />
            시험
          </label>
        </div>
        <label>
          점심 계획 / 실제 인원
          <div className="waste-pair">
            <input type="number" min={0} placeholder="계획" value={f.plannedLunch} onChange={(e) => setF({ ...f, plannedLunch: e.target.value })} />
            <input type="number" min={0} placeholder="실제" value={f.actualLunch} onChange={(e) => setF({ ...f, actualLunch: e.target.value })} />
          </div>
        </label>
        <label>
          저녁 계획 / 실제 인원
          <div className="waste-pair">
            <input type="number" min={0} placeholder="계획" value={f.plannedDinner} onChange={(e) => setF({ ...f, plannedDinner: e.target.value })} />
            <input type="number" min={0} placeholder="실제" value={f.actualDinner} onChange={(e) => setF({ ...f, actualDinner: e.target.value })} />
          </div>
        </label>
        <button className="primary" type="submit" disabled={!f.date}>
          {exists ? "이 날짜 덮어쓰기" : "일별 자료 저장"}
        </button>
      </form>
      {rows.length ? (
        <div className="waste-table-wrap">
          <table className="waste-table">
            <thead>
              <tr>
                <th>날짜</th>
                <th>선호도</th>
                <th>메뉴 구성</th>
                <th>매점</th>
                <th>운동장</th>
                <th>기온</th>
                <th>강수</th>
                <th>점심 실제</th>
                <th>저녁 실제</th>
                <th>표시</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.date}>
                  <td>
                    {md(r.date)} ({weekday(r.date)})
                  </td>
                  <td>{fmt(r.survey ?? null, 2)}</td>
                  <td>{fmt(r.menuScore, 2)}</td>
                  <td>{fmt(r.store, 0)}</td>
                  <td>
                    {r.lunchGame || r.dinnerGame
                      ? `${[r.lunchGame ? "점심" : "", r.dinnerGame ? "저녁" : ""].filter(Boolean).join("·")} ${
                          gameSkipOf(r, opts) ? `${gameSkipOf(r, opts)}명 (${Math.round((gameSkipOf(r, opts) / opts.students) * 100)}%)` : "비로 취소"
                        }`
                      : "-"}
                  </td>
                  <td>{fmt(r.temp)}</td>
                  <td>{fmt(r.rain)}</td>
                  <td>{r.actualLunch ?? "-"}</td>
                  <td>{r.actualDinner ?? "-"}</td>
                  <td>{r.tags.join(", ") || "-"}</td>
                  <td>
                    <button type="button" className="ghost" onClick={() => edit(r)}>
                      수정
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <b>데이터 없음</b>
          <strong>아직 일별 자료가 없습니다</strong>
          <p>날짜별 메뉴 점수, 매점 지수, 운동장 경기 여부를 입력하세요.</p>
        </div>
      )}
      {rows.length > 0 && (
        <p className="muted-copy">
          {eachDate(rows[0].date, rows[rows.length - 1].date).length - rows.length > 0
            ? `${md(rows[0].date)}~${md(rows[rows.length - 1].date)} 사이에 자료가 없는 날이 ${eachDate(rows[0].date, rows[rows.length - 1].date).length - rows.length}일 있습니다.`
            : "기간 안의 모든 날짜에 자료가 있습니다."}
        </p>
      )}
    </section>
  );
}
